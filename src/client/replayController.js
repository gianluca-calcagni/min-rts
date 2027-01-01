"use strict";

// The page that shows the recorded games (replay.html).
// It moves back and forth through the rounds, and it shows either the whole map or only what a player could see.
// The recordings come either from a file or from the server of the game.
// Depends on utils.js, connection.js and hexBoard.js.

// CLASSES //

class Recording { // A recorded game: its start, and all its rounds. The coordinates are global //
    /* REMARK: the state number 0 is the start of the game, and the state number N is the end of the N-th recorded round */

    // INSTANCE PROPERTIES //
    header;          // first record of the file: options, players, units and holes at the start of the game
    rounds;          // list of the records of all the rounds
    unitLabels = {}; // map: unitId → emoticon

    // CONSTRUCTOR //
    constructor( text ) {
        console.assert( typeof text === "string", "Invalid argument found on constructor", text );
        let records;
        try {
            records = text.trim().split( "\n" ).map( function( line ) { return JSON.parse( line ); } );
        } catch ( e ) {
            records = [];
        }
        if ( records.length === 0 || records[ 0 ].type !== "header" ) throw new Error( "This is not the recording of a game" );
        this.header = records[ 0 ];
        this.rounds = records.filter( function( record ) { return record.type === "round"; } );

        // Decide the emoticon of each unit //
        /* The unit IDs of the older recordings are not emoticons */
        let areIdsEmojis = this.header.version >= 2;
        this.header.units.forEach( function( unit, index ) {
            this.unitLabels[ unit.id ] = unit.emoji || ( areIdsEmojis ? unit.id : unitEmojis[ index % unitEmojis.length ] );
        }, this );
    }

    // METHODS //
    get lastState() { // Gets the number of the last state //
        return this.rounds.length;
    }
    get config() { // Gets the options of the game //
        return this.header.config;
    }
    get module() { // Gets the description of the module, or undefined if the recording is older than the modules //
        return this.header.module;
    }
    get players() { // Gets the list of all the players //
        return this.header.players;
    }
    getPlayer( playerId ) { // Gets a player, or null if there is no such player //
        return this.players.find( function( player ) { return player.id === playerId; } ) || null;
    }
    getRoundNumber( state ) { // Gets the number of the round, as it was shown during the game //
        console.assert( Number.isInteger(state), "Invalid argument found on method", this, state );
        if ( this.rounds.length === 0 ) return 0;
        return ( state === 0 ) ? this.rounds[ 0 ].n - 1 : this.rounds[ state - 1 ].n;
    }
    getUnits( state ) { // Gets all the units //
        console.assert( Number.isInteger(state), "Invalid argument found on method", this, state );
        return ( state === 0 ) ? this.header.units : this.rounds[ state - 1 ].units;
    }
    getPlayerProperties( state ) { // Gets what the players have in this module: map: playerId → map from title to value. It is empty if they have nothing //
        console.assert( Number.isInteger(state), "Invalid argument found on method", this, state );
        let records = ( state === 0 ? this.header : this.rounds[ state - 1 ] ).playerProperties || {};
        let descriptions = this.module?.playerProperties || {};
        return Object.fromEntries( Object.entries( records ).map( function( [ playerId, properties ] ) {
            return [ playerId, Object.fromEntries( Object.keys( descriptions ).map( function( name ) { return [ descriptions[ name ].title, properties[ name ] ]; } ) ) ];
        } ) );
    }
    getEvents( state ) { // Gets the events of the round that leads to some state //
        console.assert( Number.isInteger(state), "Invalid argument found on method", this, state );
        if ( state === 0 ) return [];
        return GameEvent.getEventsOfRound( this.getUnits( state - 1 ), this.getUnits( state ), this.rounds[ state - 1 ].intents || [] );
    }
    getNextIntents( state ) { // Gets what the units are about to do //
        console.assert( Number.isInteger(state), "Invalid argument found on method", this, state );
        if ( state === this.lastState ) return [];
        /* A converted unit is recorded with the intent of its attacker, together with its own one. The older recordings do not have the latter */
        return ( this.rounds[ state ].intents || [] ).map( function( intent ) {
            return intent.ownIntent ? { unitId: intent.unitId, ...intent.ownIntent } : intent;
        } );
    }
    getFaction( playerId, observer ) { // Gets the faction of a player as seen by another one. Without any observer, it is the first player who watches //
        console.assert( playerId, "Null argument found on method", this, playerId );
        /* The factions are not recorded, but they depend on the order of the players only: the neutral player is always the last one */
        let index = this.players.findIndex( function( player ) { return player.id === playerId; } );
        let isNeutral = ( index === this.players.length - 1 ) || ( index >= orderedFactions.length );
        let faction = isNeutral ? Faction.Neutral : orderedFactions[ index ];
        return observer ? swapFactionForRecipient( faction, this.getFaction( observer.id, null ) ) : faction;
    }
}

class ReplayViewer { // Shows a recording on the board //
    // INSTANCE PROPERTIES //
    recording = null;     // the Recording to show, if any
    state = 0;            // number of the state on the screen: see Recording
    player = null;        // the player whose view is shown, or null to show the whole map
    speed = 500;          // milliseconds between two rounds, when playing automatically
    showCoords = false;   // true if each cell displays its coordinates
    board;                // the Board, in the coordinates of the current view
    positions;            // list of all the Position of the board
    holeCells;            // set: cellId → true (all the holes, in global coordinates)
    memories;             // what the current player knows at each state, in global coordinates. It is calculated only when needed
    automaticPlay = null; // timer of the automatic play

    // Elements of the page //
    boardElement; // the HTML element that contains the board
    statsElement; // number of units of each player
    timeElement;  // number of the round
    roundElement; // slider that goes straight to any round
    playToggleButtonElement; // button that starts and stops the automatic play

    // STATIC PROPERTIES //
    // CONSTRUCTOR //
    constructor( boardElement, statsElement, timeElement, roundElement, playToggleButtonElement ) {
        console.assert( boardElement && statsElement && timeElement && roundElement && playToggleButtonElement, "Null argument found on constructor", boardElement, statsElement, timeElement, roundElement, playToggleButtonElement );
        this.boardElement = boardElement;
        this.statsElement = statsElement;
        this.timeElement = timeElement;
        this.roundElement = roundElement;
        this.playToggleButtonElement = playToggleButtonElement;
    }

    // METHODS //
    show( recording ) { // Shows a recording from its start //
        console.assert( recording, "Null argument found on method", this, recording );
        this.stopAutomaticPlay();
        this.recording = recording;
        this.holeCells = this.getHoleCells();
        this.state = 0;
        this.roundElement.max = recording.lastState;
        this.setPlayer( null );
    }
    getHoleCells() { // Gets the set of all the holes //
        let holeCells = {};
        if ( this.recording.header.holeCells ) {
            this.recording.header.holeCells.forEach( function( coords ) { holeCells[ coords.toString() ] = true; } );
            return holeCells;
        }
        /* The older recordings do not list the holes, but at that time they depended on the degrees of freedom only */
        let config = this.recording.config;
        this.createBoard( config.shape, {} ).createRows().flat().forEach( function( position ) {
            if ( position.type === Position.Type.Internal && isHole( position.cellX, position.cellY, config.degreesOfFreedom ) ) holeCells[ position.cellId ] = true;
        } );
        return holeCells;
    }
    createBoard( shape, holeCells ) { // Creates an empty board //
        console.assert( shape && holeCells, "Null argument found on method", this, shape, holeCells );
        let config = this.recording.config;
        let board = new Board( { length: config.length, shape: shape, diameter: 2*config.length - 1, degreesOfFreedom: config.degreesOfFreedom } );
        board.holeCells = holeCells;
        return board;
    }
    setPlayer( playerId ) { // Shows what a player could see, in its own coordinates. Without a player, it shows the whole map //
        this.player = this.recording.getPlayer( playerId );
        this.memories = [];
        let shape = this.recording.config.shape;
        this.board = this.createBoard( this.player ? getLocalShape( shape, this.player ) : shape, this.getLocalCells( this.holeCells ) );
        let rows = this.board.createRows();
        this.positions = rows.flat();
        this.boardElement.replaceChildren( createBoardElement( rows, this.showCoords ) );
        this.render( false );
    }

    // NAVIGATION //
    goTo( state, isAnimated = false ) { // Shows some state. The animations make sense only if it follows the previous one //
        console.assert( Number.isInteger(state), "Invalid argument found on method", this, state );
        this.state = Math.min( Math.max( state, 0 ), this.recording.lastState );
        this.render( isAnimated );
    }
    stepForward() { // Shows the next round //
        if ( this.state < this.recording.lastState ) this.goTo( this.state + 1, true );
    }
    stepBack() { // Shows the previous round //
        if ( this.state > 0 ) this.goTo( this.state - 1 );
    }
    toggleAutomaticPlay() { // Starts the automatic play, or stops it if it is already running //
        if ( this.automaticPlay ) {
            this.stopAutomaticPlay();
            return;
        }
        if ( this.state === this.recording.lastState ) this.goTo( 0 ); // watch it again
        this.startAutomaticPlay();
    }
    startAutomaticPlay() { // Shows one round after the other until the end //
        let viewer = this;
        this.automaticPlay = setInterval( function() {
            viewer.stepForward();
            if ( viewer.state === viewer.recording.lastState ) viewer.stopAutomaticPlay();
        }, this.speed );
        this.playToggleButtonElement.value = "Pause ⏸";
        this.playToggleButtonElement.classList.add( "is-playing" );
    }
    stopAutomaticPlay() { // Stops the automatic play, if it is running //
        clearInterval( this.automaticPlay );
        this.automaticPlay = null;
        this.playToggleButtonElement.value = "Play ▶";
        this.playToggleButtonElement.classList.remove( "is-playing" );
    }
    setSpeed( speed ) { // Changes the speed of the automatic play, even when it is running //
        console.assert( Number.isInteger(speed), "Invalid argument found on method", this, speed );
        this.speed = speed;
        if ( !this.automaticPlay ) return;
        this.stopAutomaticPlay();
        this.startAutomaticPlay();
    }

    // COORDINATES //
    getCellId( x, y ) { // Gets the ID of the cell at some global coordinates //
        console.assert( Number.isInteger(x) && Number.isInteger(y), "Invalid argument found on method", this, x, y );
        return getCanonicalCoords( x, y, this.recording.config.length, this.recording.config.shape ).toString();
    }
    getLocalCellId( x, y ) { // Gets the ID of the same cell in the current view //
        console.assert( Number.isInteger(x) && Number.isInteger(y), "Invalid argument found on method", this, x, y );
        if ( !this.player ) return this.getCellId( x, y );
        return globalToLocal( x, y, this.player, this.recording.config.length, this.recording.config.shape ).toString();
    }
    getLocalCells( cells ) { // Translates a set of cells to the current view. The set is a map: cellId → anything //
        console.assert( cells, "Null argument found on method", this, cells );
        let localCells = {};
        for ( let cellId in cells ) {
            let coords = cellId.split( "," ).map( Number );
            localCells[ this.getLocalCellId( coords[0], coords[1] ) ] = cells[ cellId ];
        }
        return localCells;
    }
    getLocalDirection( direction ) { // Translates a direction to the current view //
        return ( this.player && direction ) ? globalToLocalDirection( direction, this.player ) : direction;
    }

    // SIGHT AND MEMORY OF THE PLAYERS //
    getSight( state ) { // Gets what the units of the current player can see: a set of cells and a set of holes //
        console.assert( Number.isInteger(state), "Invalid argument found on method", this, state );
        let viewer = this;
        let sight = { cells: {}, holes: {} };
        function look( unit ) { // Adds what a unit can see //
            let { length, shape } = viewer.recording.config;
            let { cells, holes } = lookAround( unit.x, unit.y, unit.sight ?? DEFAULT_SIGHT, unit.sightDirections, function( cellId ) { return viewer.holeCells[ cellId ]; }, length, shape );
            cells.concat( unit.revealedCells || [] ).forEach( function( coords ) { sight.cells[ coords.toString() ] = true; } );
            holes.forEach( function( coords ) { sight.holes[ coords.toString() ] = true; } );
        }
        this.recording.getUnits( state ).forEach( function( unit ) {
            if ( unit.playerId === viewer.player.id ) look( unit );
        } );
        return sight;
    }
    getMemory( state ) { // Gets what the current player has seen so far: the cells, the holes, and the ghosts of the neutral units //
        console.assert( Number.isInteger(state), "Invalid argument found on method", this, state );
        /* The memory of a state depends on all the previous ones, so it is calculated in order and only once */
        while ( this.memories.length <= state ) {
            let previousMemory = this.memories[ this.memories.length - 1 ] || { cells: {}, holes: {}, ghosts: {} };
            let sight = this.getSight( this.memories.length );
            let visibleUnits = this.recording.getUnits( this.memories.length ).map( function( unit ) {
                return { unitId: unit.id, cellId: this.getCellId( unit.x, unit.y ), faction: this.recording.getFaction( unit.playerId, this.player ) };
            }, this ).filter( function( unit ) { return sight.cells[ unit.cellId ]; } );
            this.memories.push( {
                cells: this.getUnion( previousMemory.cells, sight.cells ),
                holes: this.getUnion( previousMemory.holes, sight.holes ),
                ghosts: getUpdatedGhosts( previousMemory.ghosts, sight.cells, visibleUnits )
            } );
        }
        return this.memories[ state ];
    }
    getUnion( cells, newCells ) { // Gets the union of two sets of cells //
        console.assert( cells && newCells, "Null argument found on method", this, cells, newCells );
        /* Most of the times there is nothing new, so the same set can be used by many states */
        let areAllKnown = Object.keys( newCells ).every( function( cellId ) { return cells[ cellId ]; } );
        return areAllKnown ? cells : { ...cells, ...newCells };
    }

    // RENDERING //
    render( isAnimated ) { // Shows the current state //
        let sight = this.player ? this.getSight( this.state ) : null; // null means that everything is visible
        let memory = this.player ? this.getMemory( this.state ) : null;
        if ( memory && this.recording.config.unknownHoles ) this.board.holeCells = this.getLocalCells( memory.holes );

        let eventsByUnit = this.getEventsByUnit( sight );
        let view = {
            isAnimated: isAnimated,
            visibleCells: sight ? this.getLocalCells( sight.cells ) : null,
            visitedCells: memory ? this.getLocalCells( memory.cells ) : {},
            piecesByCell: this.getPiecesByCell( sight, eventsByUnit ),
            ghostsByCell: memory ? this.getGhostsByCell( memory, eventsByUnit ) : {}
        };
        view.spottedUnitIds = this.getSpottedUnitIds( view.piecesByCell );
        this.boardElement.classList.toggle( "is-two-way", !this.player ); // the orders of all the players are shown
        this.positions.forEach( function( position ) { this.renderPosition( position, view ); }, this );
        if ( isAnimated ) this.renderContestedCells( eventsByUnit, view );
        this.renderHeader();
    }
    getEventsByUnit( sight ) { // Gets the events of the last round, as a map from the ID of their unit. A player knows only some of them //
        let events = this.recording.getEvents( this.state );
        if ( sight ) {
            events = GameEvent.getKnownEvents( events, this.player.id, this.getVisibleUnitIds( this.state, sight ) );
        }
        return Object.fromEntries( events.map( function( event ) { return [ event.unitId, event ]; } ) );
    }
    getVisibleUnitIds( state, sight ) { // Gets the units that are in sight in some state, as a set of IDs //
        console.assert( Number.isInteger(state) && sight, "Null argument found on method", this, state, sight );
        let visibleUnitIds = {};
        this.recording.getUnits( state ).forEach( function( unit ) {
            if ( sight.cells[ this.getCellId( unit.x, unit.y ) ] ) visibleUnitIds[ unit.id ] = true;
        }, this );
        return visibleUnitIds;
    }
    getSpottedUnitIds( piecesByCell ) { // Gets the enemies that the current player has just spotted, as a set of IDs //
        console.assert( piecesByCell, "Null argument found on method", this, piecesByCell );
        if ( !this.player || this.state === 0 ) return {};
        let previousState = this.state - 1;
        return getSpottedUnitIds( Object.values( piecesByCell ), this.getVisibleUnitIds( previousState, this.getSight( previousState ) ) );
    }
    getPiecesByCell( sight, eventsByUnit ) { // Gets the units to be shown, as a map from the ID of their cell in the current view //
        console.assert( eventsByUnit, "Null argument found on method", this, eventsByUnit );
        let nextDirections = {};
        this.recording.getNextIntents( this.state ).forEach( function( intent ) { nextDirections[ intent.unitId ] = intent.direction; } );

        let piecesByCell = {};
        this.recording.getUnits( this.state ).forEach( function( unit ) {
            if ( sight && !sight.cells[ this.getCellId( unit.x, unit.y ) ] ) return;
            let event = eventsByUnit[ unit.id ] || null;

            /* A player knows what its own units are about to do, but not the others */
            let isOrderKnown = !this.player || unit.playerId === this.player.id;
            piecesByCell[ this.getLocalCellId( unit.x, unit.y ) ] = {
                unitId: unit.id,
                faction: this.recording.getFaction( unit.playerId, this.player ),
                properties: getLocalProperties( unit.properties || {}, this.recording.module?.unitProperties || {}, this.player ),
                isOrderKnown: isOrderKnown,
                nextDirection: isOrderKnown ? this.getLocalDirection( nextDirections[ unit.id ] ) : null,
                event: event
            };
        }, this );
        return piecesByCell;
    }
    getGhostsByCell( memory, eventsByUnit ) { // Gets the units that are out of sight, but the current player knows something about them //
        console.assert( memory && eventsByUnit, "Null argument found on method", this, memory, eventsByUnit );
        let ghostsByCell = {};

        // Neutral units seen in the past //
        let neutralGhosts = this.getLocalCells( memory.ghosts );
        for ( let cellId in neutralGhosts ) {
            ghostsByCell[ cellId ] = { unitId: neutralGhosts[ cellId ], faction: Faction.Neutral, event: null };
        }

        // Units that the player has just lost //
        this.recording.getUnits( this.state ).forEach( function( unit ) {
            let event = eventsByUnit[ unit.id ];
            if ( event && event.previousPlayerId === this.player.id ) {
                ghostsByCell[ this.getLocalCellId( unit.x, unit.y ) ] = { unitId: unit.id, faction: this.recording.getFaction( unit.playerId, this.player ), event: event };
            }
        }, this );
        return ghostsByCell;
    }
    renderPosition( position, view ) { // Shows one position of the board //
        console.assert( position && view, "Null argument found on method", this, position, view );
        let cellElement = document.getElementById( position.id );
        let positionElement = cellElement.parentElement;
        let stepElement = positionElement.children[ 0 ];
        let unitElement = positionElement.children[ 1 ];

        // Holes: they may be discovered, or forgotten when going back in time //
        let isDiscovered = position.renderType( positionElement );
        if ( isDiscovered && view.isAnimated ) playAnimation( cellElement, "anim-discovered" );
        if ( !position.isHoleCell ) cellElement.classList.remove( "anim-discovered" );

        // Fog of war //
        let isVisible = !view.visibleCells || !!view.visibleCells[ position.cellId ];
        cellElement.classList.toggle( "is-visible", isVisible );
        cellElement.classList.toggle( "was-visited", !!view.visitedCells[ position.cellId ] );
        positionElement.classList.toggle( "is-near", !this.player || position.isNearOwnPiece( view.piecesByCell ) ); // without a player, the whole map is lit in the same way

        // Units //
        let isInMap = position.type === Position.Type.Internal || position.type === Position.Type.Border;
        let piece = isInMap ? view.piecesByCell[ position.cellId ] : null;
        let ghost = isInMap && !isVisible ? view.ghostsByCell[ position.cellId ] : null;
        setOutcome( positionElement, null );
        if ( piece ) {
            this.renderPiece( piece, view.isAnimated, positionElement, unitElement, stepElement );
            if ( view.isAnimated && view.spottedUnitIds[ piece.unitId ] ) playSpottedAnimation( piece.faction, cellElement );
        } else if ( ghost ) {
            renderGhost( ghost.unitId, this.recording.unitLabels[ ghost.unitId ], ghost.faction, unitElement, stepElement );
            if ( ghost.event ) {
                setOutcome( positionElement, ghost.event.eventType, null, Faction.Self, false );
                if ( view.isAnimated ) playEventAnimation( ghost.event.eventType, null, ghost.faction, Faction.Self, unitElement, stepElement );
            }
        } else {
            clearPiece( unitElement, stepElement );
        }
    }
    renderPiece( piece, isAnimated, positionElement, unitElement, stepElement ) { // Shows one unit, its arrow, and what has just happened to it //
        console.assert( piece && positionElement && unitElement && stepElement, "Null argument found on method", this, piece, positionElement, unitElement, stepElement );
        unitElement.dataset.label = this.recording.unitLabels[ piece.unitId ];
        unitElement.dataset.unitId = piece.unitId;
        unitElement.classList.remove( "is-ghost" );
        unitElement.classList.add( "is-piece" );
        setFactionClass( unitElement, piece.faction );
        setProperties( unitElement, piece.properties );
        setArrow( stepElement, piece.nextDirection );
        if ( piece.event ) {
            let previousPlayerId = piece.event.previousPlayerId;
            let previousFaction = previousPlayerId ? this.recording.getFaction( previousPlayerId, this.player ) : null;
            let direction = this.getLocalDirection( piece.event.direction );
            setOutcome( positionElement, piece.event.eventType, direction, previousFaction, piece.isOrderKnown );
            if ( isAnimated ) playEventAnimation( piece.event.eventType, direction, piece.faction, previousFaction, unitElement, stepElement );
        }
    }
    renderContestedCells( eventsByUnit, view ) { // Highlights the empty cells that some units could not enter //
        console.assert( eventsByUnit && view, "Null argument found on method", this, eventsByUnit, view );
        Object.values( eventsByUnit ).forEach( function( event ) {
            let cellId = this.getLocalCellId( event.toX, event.toY );
            if ( GameEvent.isDenied( event.eventType ) && !view.piecesByCell[ cellId ] ) playContestedAnimation( cellId );
        }, this );
    }
    renderHeader() { // Shows the number of the round, how many units each player has, and what else it has in this module //
        let units = this.recording.getUnits( this.state );
        let playerProperties = this.recording.getPlayerProperties( this.state );
        this.statsElement.replaceChildren( ...this.recording.players.map( function( player ) {
            let playerElement = document.createElement( "span" );
            playerElement.textContent = player.name + " " + units.filter( function( unit ) { return unit.playerId === player.id; } ).length;
            let isKnown = !this.player || player.id === this.player.id; // a player does not know what the others have //
            let texts = Object.entries( isKnown && playerProperties[ player.id ] || {} ).map( function( [ title, value ] ) { return title + " " + value; } );
            if ( texts.length > 0 ) playerElement.textContent += " (" + texts.join( ", " ) + ")";
            setFactionClass( playerElement, this.recording.getFaction( player.id, this.player ) );
            return playerElement;
        }, this ) );
        this.timeElement.textContent = "Round " + this.recording.getRoundNumber( this.state ) + " / " + this.recording.getRoundNumber( this.recording.lastState );
        this.roundElement.value = this.state;
    }
}

/* WINDOW */

window.onload = function() {
    const titleElement             = document.getElementById( "titleElement" );
    const boardElement             = document.getElementById( "boardElement" );
    const statsElement             = document.getElementById( "statsElement" );
    const timeElement              = document.getElementById( "timeElement" );
    const roundElement             = document.getElementById( "roundElement" );
    const playToggleButtonElement  = document.getElementById( "playToggleButtonElement" );
    const stepBackButtonElement    = document.getElementById( "stepBackButtonElement" );
    const stepForwardButtonElement = document.getElementById( "stepForwardButtonElement" );
    const speedElement             = document.getElementById( "speedElement" );
    const perspectiveElement       = document.getElementById( "perspectiveElement" );
    const openButtonElement        = document.getElementById( "openButtonElement" );
    const fileElement              = document.getElementById( "fileElement" );
    const noticeElement            = document.getElementById( "noticeElement" );

    const params = new URLSearchParams( window.location.search );

    const viewer = new ReplayViewer( boardElement, statsElement, timeElement, roundElement, playToggleButtonElement );
    viewer.showCoords = ( params.get( "showCoords" ) === "true" );

    function showNotice( text ) { // Explains what is going on. An empty text removes the notice //
        noticeElement.innerText = text;
        noticeElement.hidden = !text;
    }

    function showRecording( text ) { // Shows the content of a file //
        let recording;
        try {
            recording = new Recording( text );
        } catch ( e ) {
            showNotice( e.message );
            return;
        }
        showNotice( "" );
        wearModule( recording.module );
        document.title = titleElement.textContent = ( recording.module?.title || "MIN RTS" ) + " — Replay";
        viewer.show( recording );
        perspectiveElement.length = 1; // the first choice is for all the players
        recording.players.forEach( function( player ) {
            perspectiveElement.add( new Option( player.name + " (" + player.type + ")", player.id ) );
        } );
        [ perspectiveElement, roundElement, playToggleButtonElement, stepBackButtonElement, stepForwardButtonElement ].forEach( function( element ) {
            element.disabled = false;
        } );
        document.onkeydown = onKeyDown;
    }

    function downloadRecording( server, gameId ) { // Asks a server for the recording of a game //
        openConnection( server, function( connection ) {
            connection.onClose = showNotice;
            connection.onMessage = function( message ) {
                connection.close();
                if ( message.type === "Recording" ) {
                    showRecording( message.text );
                } else {
                    showNotice( message.reason );
                }
            };
            connection.send( { type: "GetRecording", gameId: gameId } );
        }, function() {
            showNotice( "The server is not answering. If you have the file of the recording, click on \"Open\" and choose it." );
        } );
    }

    function downloadFile( fileURL ) { // Loads a file from the web //
        fetch( fileURL ).then( function( response ) {
            if ( !response.ok ) throw new Error( response.statusText );
            return response.text();
        } ).then( showRecording ).catch( function() {
            /* A page opened from the disk is not allowed to read other files by itself */
            showNotice( "The file " + fileURL + " is not available. If it is on your computer, click on \"Open\" and choose it." );
        } );
    }

    // Open the recording mentioned in the URL, if any //
    if ( params.has( "file" ) || params.has( "gameId" ) ) showNotice( "Loading…" );
    if ( params.has( "file" ) ) {
        downloadFile( params.get( "file" ) );
    } else if ( params.has( "gameId" ) ) {
        downloadRecording( params.get( "server" ) || LocalConnection.ADDRESS, params.get( "gameId" ) );
    }

    openButtonElement.addEventListener( "click", function() {
        fileElement.click();
    }, false );
    fileElement.addEventListener( "change", function() {
        let file = fileElement.files[ 0 ];
        if ( file ) file.text().then( showRecording );
        fileElement.value = ""; // so that the same file can be opened again
    }, false );
    playToggleButtonElement.addEventListener( "click", function() {
        viewer.toggleAutomaticPlay();
    }, false );
    stepBackButtonElement.addEventListener( "click", function() {
        viewer.stepBack();
    }, false );
    stepForwardButtonElement.addEventListener( "click", function() {
        viewer.stepForward();
    }, false );
    roundElement.addEventListener( "input", function() {
        viewer.stopAutomaticPlay();
        viewer.goTo( Number( roundElement.value ) );
    }, false );
    speedElement.addEventListener( "change", function() {
        viewer.setSpeed( Number( speedElement.value ) );
    }, false );
    perspectiveElement.addEventListener( "change", function() {
        viewer.setPlayer( perspectiveElement.value );
    }, false );

    function onKeyDown( event ) {
        if ( event.target.tagName === "SELECT" || event.ctrlKey || event.altKey || event.metaKey ) return; // the lists and the browser have their own keys
        switch ( event.key ) {
            case " ": case "p": case "P":
                viewer.toggleAutomaticPlay();
                break;
            case "ArrowRight": case "h": case "H":
                viewer.stepForward();
                break;
            case "ArrowLeft":
                viewer.stepBack();
                break;
            default:
                return;
        }
        event.preventDefault();
    }
}
