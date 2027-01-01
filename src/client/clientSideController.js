"use strict";

// This file must be loaded after utils.js, connection.js and hexBoard.js. It never refers to the classes in domain.js.

// CLASSES //

class Piece { // Client-side representation of a visible unit, built from RoundResult.visibleUnits //
    // INSTANCE PROPERTIES //
    unitId; // ID of this unit: it is an emoticon, also used as its label
    x; // coordinate X of the cell where this piece is
    y; // coordinate Y of the cell where this piece is
    isFriendly; // true if (and only if) this piece belongs to this player
    faction; // owner of this piece as seen by this player: a Faction value. This player's own pieces are always Faction.Self
    properties; // what the unit has in this module: map from name to value. The directions are in the coordinates of this player
    currentIntentDirection; // direction of an enemy intent, sent by the server only in case of the cheat ShowIntents
    nextDirection = null;   // direction of the next step of a friendly piece, according to its standing order. Null if it will hold

    // CONSTRUCTOR //
    constructor( data ) {
        console.assert( data, "Null argument found on constructor", data );
        this.unitId = data.unitId;
        this.x = data.x;
        this.y = data.y;
        this.isFriendly = data.isFriendly;
        this.faction = data.faction;
        this.properties = data.properties;
        this.currentIntentDirection = data.currentIntentDirection;
    }
}

class Order { // A standing order given by the player to one unit. It may last for many rounds, but the server does not know it: at each round, the server receives the next step only //
    // INSTANCE PROPERTIES //
    type; // type of this order
    direction = null; // direction of the last step made by the unit. For a marching unit, it is the direction to follow
    targetX = null; // coordinate X of the cell to reach
    targetY = null; // coordinate Y of the cell to reach
    targetUnitId = null; // ID of the unit to chase or to escort, as long as it is visible

    // STATIC PROPERTIES //
    static Type = Object.freeze({
        "Move":  "Move",  /* the unit must reach some cell, or follow some other unit */
        "March": "March"  /* the unit must keep going in the same direction */
        /* There is no order for the units on hold */
    });

    // CONSTRUCTOR //
    constructor( type ) {
        console.assert( type, "Null argument found on constructor", type );
        this.type = type;
    }

    // FUNCTIONS //
    static createMove( targetX, targetY, targetUnitId ) { // Creates an order about reaching some cell, or following the unit in that cell //
        console.assert( Number.isInteger(targetX) && Number.isInteger(targetY), "Invalid argument found on function", targetX, targetY );
        let order = new Order( Order.Type.Move );
        order.targetX = targetX;
        order.targetY = targetY;
        order.targetUnitId = targetUnitId;
        return order;
    }
    static createMarch( direction ) { // Creates an order about marching in some direction //
        console.assert( direction, "Null argument found on function", direction );
        let order = new Order( Order.Type.March );
        order.direction = direction;
        return order;
    }
}

class PlayerMemory { // What the player has in mind about one game. The browser keeps it, so that nothing is lost after refreshing the page //
    /* REMARK: the server knows everything else. The session storage belongs to one browser tab, and it is erased when that tab is closed */

    // INSTANCE PROPERTIES //
    gameId;      // ID of the game
    orders = {}; // map: unitId → Order (standing orders of the friendly pieces)
    ghosts = {}; // map: cellId → unitId (neutral units that were seen in the past)
    seatKey;     // secret received from the server, to take the same seat again

    // STATIC PROPERTIES //
    static KEY_PREFIX = "minrts:"; // first part of all the keys used in the storage

    // CONSTRUCTOR //
    constructor( gameId ) {
        console.assert( gameId, "Null argument found on constructor", gameId );
        this.gameId = gameId;
    }

    // METHODS //
    save( orders, ghosts ) { // Saves everything into the storage //
        console.assert( orders && ghosts, "Null argument found on method", this, orders, ghosts );
        this.orders = orders;
        this.ghosts = ghosts;
        try {
            window.sessionStorage.setItem( PlayerMemory.KEY_PREFIX + this.gameId, JSON.stringify( { orders: orders, ghosts: ghosts, seatKey: this.seatKey } ) );
        } catch ( e ) {
            /* The storage is either full or forbidden. The game goes on, but refreshing the page will put all the pieces on hold */
        }
    }
    load() { // Loads everything from the storage, if this tab knows the game //
        try {
            let record = JSON.parse( window.sessionStorage.getItem( PlayerMemory.KEY_PREFIX + this.gameId ) );
            if ( record ) {
                this.orders = record.orders;
                this.ghosts = record.ghosts;
                this.seatKey = record.seatKey;
            }
        } catch ( e ) {
            /* The storage is forbidden */
        }
    }
}

class Pathfinder { // Moves many units towards their targets without letting them block each other //
    /* REMARK: this is known as "prioritized planning with a reservation table", the technique behind Cooperative A* (Silver, 2005).
    Here it looks one step ahead only, and it does not predict what the units of the other players will do.
    As an exception, the cell of a hostile unit does not need any reservation: many units can attack it together, so that it takes more than one enemy to stop them */

    // FUNCTIONS //
    static getNextDirections( travellers, board, hostileCells = {} ) { // Gets the map from the ID of each travelling unit to the direction of its next step, or null if it must hold. A traveller is { unitId, x, y, targetX, targetY }, and the hostile cells are a set: cellId → true //
        console.assert( travellers && board, "Null argument found on function", travellers, board );
        // The units closer to their target choose first //
        let unitIdToDistance = {};
        travellers.forEach( function( traveller ) {
            unitIdToDistance[ traveller.unitId ] = getDistance( traveller.x, traveller.y, traveller.targetX, traveller.targetY, board.length, board.shape );
        } );
        let sortedTravellers = [ ...travellers ].sort( function( a, b ) {
            return unitIdToDistance[ a.unitId ] - unitIdToDistance[ b.unitId ] || ( a.unitId < b.unitId ? -1 : 1 );
        } );

        // Each unit reserves its favourite cell among those still available, otherwise it holds //
        let reservedCellIds = {};
        let attackerCellIds = {}; // cells of the units that are about to attack. They are likely to stay there
        let unitIdToDirection = {};
        sortedTravellers.forEach( function( traveller ) {
            let steps = Pathfinder.getBestSteps( traveller, board ).filter( function( step ) { return !reservedCellIds[ step.cellId ]; } );
            /* If there is a choice, go around the attackers and join them. Otherwise push them from behind, which defends them */
            let step = steps.find( function( step ) { return !attackerCellIds[ step.cellId ]; } ) || steps[ 0 ];
            if ( step && hostileCells[ step.cellId ] ) {
                attackerCellIds[ getCanonicalCoords( traveller.x, traveller.y, board.length, board.shape ).toString() ] = true;
            } else if ( step ) {
                reservedCellIds[ step.cellId ] = true;
            }
            unitIdToDirection[ traveller.unitId ] = step ? step.direction : null;
        } );
        return unitIdToDirection;
    }
    static getBestSteps( traveller, board ) { // Gets the steps that bring a unit as close as possible to its target. They are all equivalent, but the first one is the favourite //
        console.assert( traveller && board, "Null argument found on function", traveller, board );
        let targetDelta = getCanonicalCoords( traveller.targetX - traveller.x, traveller.targetY - traveller.y, board.length, board.shape );
        let targetSextant = Compass.getSextant( targetDelta[0], targetDelta[1] );

        // Find all the possible steps //
        let steps = [];
        orderedDirections.forEach( function( direction ) {
            let increment = directionIncrements[ direction ];
            let cell = getCanonicalCoords( traveller.x + increment[0], traveller.y + increment[1], board.length, board.shape );
            if ( !board.holeCells[ cell.toString() ] ) {
                steps.push({
                    direction: direction,
                    cellId: cell.toString(),
                    distance: getDistance( cell[0], cell[1], traveller.targetX, traveller.targetY, board.length, board.shape ),
                    turnsNumber: Compass.getTurnsNumber( Compass.getSextant( increment[0], increment[1] ), targetSextant )
                });
            }
        } );

        // Keep the best ones only //
        let minDistance = Math.min( ...steps.map( function( step ) { return step.distance; } ) );
        return steps.filter( function( step ) {
            return step.distance === minDistance;
        } ).sort( function( a, b ) {
            return a.turnsNumber - b.turnsNumber;
        } );
    }
}

class Command { // A player instruction for one unit, sent to the server via SubmitCommands //
    // INSTANCE PROPERTIES //
    unitId;      // ID of the unit that receives this command
    commandType; // type of this command: "Move", "Hold", or "March"
    targetX;     // coordinate X of the cell to reach, or null if it does not matter
    targetY;     // coordinate Y of the cell to reach, or null if it does not matter
    directionX;  // increment of the coordinate X for a marching unit, or null if it does not matter
    directionY;  // increment of the coordinate Y for a marching unit, or null if it does not matter

    // CONSTRUCTOR //
    constructor( unitId, commandType, targetX, targetY, directionX, directionY ) {
        console.assert( unitId && commandType, "Null argument found on constructor", unitId, commandType );
        this.unitId = unitId;
        this.commandType = commandType;
        this.targetX = targetX !== undefined ? targetX : null;
        this.targetY = targetY !== undefined ? targetY : null;
        this.directionX = directionX !== undefined ? directionX : null;
        this.directionY = directionY !== undefined ? directionY : null;
    }
}

class Play { // The game as seen by the player: it shows the board, it collects the orders, and it talks to the server //
    // INSTANCE PROPERTIES //
    boardElement; // the HTML element that contains the board on the screen
    board;        // the board to draw on the screen. It is a representation of the map of the game
    connection;   // conversation with the server, or null if it is over
    onGameInit;   // function that receives the first message about the game
    onStartFailed; // function that receives the reason why the game cannot start
    playerId;     // this player's ID (assigned by server)
    cheats;       // cheat flags from server

    positions;           // map: ID of the position → Position
    showCoords = false;  // when true, each cell displays its local (x,y) coordinates

    // Client-side game state (from RoundResult) //
    holeCells = {};      // set: cellId → true (holes known so far, in local coords)
    pieces = {};         // map: unitId → Piece
    piecesByCell = {};   // map: cellId → Piece
    neutralGhosts = {};  // map: cellId → unitId (neutral units, where they were seen the last time)
    lostPieces = {};     // map: cellId → event (friendly pieces converted out of sight during the last round)
    spottedUnitIds = {}; // set: unitId → true (enemies that have come into sight during the last round)
    visibleCells = {};   // set: cellId → true
    visitedCells = {};   // set: cellId → true
    events = [];         // events from last round
    eventsByUnit = {};   // map: unitId → event
    playerStats = {};    // { playerUnitCount, totalUnitCount, playerStatus, ordersLimit, properties }
    playerProperties = {}; // what the players have in this module: map: name → { title, … }
    roundNumber = 0;     // number of the last round

    selectedPieces = {}; // map: unitId → Piece (friendly pieces currently selected)
    orders = {};         // map: unitId → Order (standing orders of the friendly pieces; those on hold have none)
    hasTooManyOrders = false; // true if the player has just sent more orders than the module allows: nobody follows them
    isRecorded = false;  // true if the server is recording this game
    memory;              // the PlayerMemory used to resume this game after refreshing the page
    isWaitingForServer = false; // true while the server is resolving a round
    answerTimer;         // timer that detects a server that does not answer
    isGameOverForPlayer = false; // true if (and only if) the game is over, or this player has been defeated
    automaticPlay;       // timer of the automatic play, or null if it is not running
    autoPlaySpeed;       // milliseconds between two rounds of the automatic play. If it is missing, there is a default

    hoveredTwinElement = null; // internal position highlighted while hovering its copy on the border of the map
    isRightClick = false; // true if the mouse button being pressed is the right one
    selectionBoxElement;  // the selection box that is used to select multiple pieces with the mouse
    isSelectionBoxDragging = false; // true if the player is drawing the selection box
    selectionBoxX = null; // coordinate X of the point of the page where the selection box starts
    selectionBoxY = null; // coordinate Y of the point of the page where the selection box starts
    #listenerAbort = null; // AbortController for event listeners (cleanup on re-render)

    // Elements of the header //
    ordersElement; // number of orders for the next round, or null if the module does not limit them
    statsElement; // number of units of the player, or the final banner
    timeElement;  // number of the round
    recElement;   // sign that the game is being recorded
    playToggleButtonElement; // button that starts and stops the automatic play
    replayButtonElement; // button that opens the replay viewer
    resignButtonElement; // button to give up

    // STATIC PROPERTIES //
    static ANSWER_TIMEOUT = 10000; // milliseconds to wait for the answer of the server

    // CONSTRUCTOR //
    constructor( boardElement, statsElement, timeElement, recElement, playToggleButtonElement, replayButtonElement, resignButtonElement ) {
        this.boardElement = boardElement;
        this.statsElement = statsElement;
        this.timeElement = timeElement;
        this.recElement = recElement;
        this.playToggleButtonElement = playToggleButtonElement;
        this.replayButtonElement = replayButtonElement;
        this.resignButtonElement = resignButtonElement;
    }

    // INITIALIZATION //
    start( connection, gameId, name ) { // Starts talking to the server, and asks for a seat: either in a specific game, or wherever the server prefers //
        console.assert( connection, "Null argument found on method", this, connection );
        let play = this;
        this.connection = connection;
        connection.onMessage = function( message ) {
            play.handleServerMessage( message );
        };
        connection.onClose = function( reason ) {
            play.handleDisconnection( reason );
        };
        let message = { type: "JoinGame", playerType: "Human", name: name };
        if ( gameId ) {
            let memory = new PlayerMemory( gameId );
            memory.load();
            message.gameId = gameId;
            message.seatKey = memory.seatKey;
        }
        this.sendMessage( message );
    }
    sendMessage( message ) { // Sends a message to the server, and waits for its answer //
        console.assert( message, "Null argument found on method", this, message );
        let play = this;
        clearTimeout( this.answerTimer );
        this.isWaitingForServer = true;
        this.connection.send( message );

        // The server may disappear without any notice //
        this.answerTimer = setTimeout( function() {
            play.stop();
            play.handleDisconnection( "The server does not answer anymore" );
        }, Play.ANSWER_TIMEOUT );
    }
    stop() { // Leaves the game. The server keeps it //
        if ( this.connection ) this.connection.close();
        this.connection = null;
    }

    // MESSAGES FROM THE SERVER //
    handleServerMessage( message ) { // Handles any message from the server //
        console.assert( message, "Null argument found on method", this, message );
        if ( message.type === "Reminder" ) { /* it is not an answer */
            this.renderTime( " · the others are waiting for you" + ( message.maxWait ? " (" + message.maxWait + " min at most)" : "" ) );
            return;
        }
        clearTimeout( this.answerTimer );
        this.isWaitingForServer = ( message.type === "Waiting" ); // the round cannot be played until all the players are ready
        switch ( message.type ) {
            case "GameInit":
                this.handleGameInit( message );
                break;
            case "RoundResult":
                this.handleRoundResult( message );
                break;
            case "Waiting":
                this.renderTime( " · waiting for the other players" );
                break;
            case "GameOver":
                this.handleGameOver( message );
                break;
            case "JoinRefused":
                this.stop();
                this.onStartFailed( message.reason );
                break;
        }
    }

    handleDisconnection( reason ) { // Stops the game, because the server is not available anymore //
        console.assert( reason, "Null argument found on method", this, reason );
        this.connection = null;
        clearTimeout( this.answerTimer );
        if ( !this.playerId ) {
            this.onStartFailed( reason );
            return;
        }
        this.stopAutomaticPlay();
        if ( this.isGameOverForPlayer ) return; // the final banner is more important
        this.recElement.innerHTML = "";
        this.statsElement.innerText = reason;
        this.statsElement.classList.add( "is-disconnected" );
    }

    handleGameInit( message ) { // Handles the initial state of the game //
        console.assert( message, "Null argument found on method", this, message );
        // Load what the player remembers about this game //
        this.playerId = message.playerId;
        this.isGameOverForPlayer = false; // if it is over, the server is about to say so
        this.memory = new PlayerMemory( message.gameId );
        this.memory.load();
        this.memory.seatKey = message.seatKey;

        // Prepare the board //
        this.cheats = message.cheats || {};
        this.isRecorded = message.isRecorded;
        this.holeCells = {};
        this.rememberHoles( message.holeCells );
        this.playerProperties = message.module.playerProperties;
        this.board = new Board( message.mapConfig );
        this.board.holeCells = this.holeCells;
        this.neutralGhosts = this.memory.ghosts;
        this.applyRoundResult( message.initialState );

        // Resume the standing orders //
        this.orders = this.memory.orders;
        this.updateOrders();
        this.planOrders();
        this.memory.save( this.orders, this.neutralGhosts );

        // Render the screen //
        this.selectFirstPiece();
        this.firstRender();
        this.renderStats( 0 );
        this.renderTime();

        // The server sends this message again when the host changes the cheats //
        if ( this.onGameInit ) this.onGameInit( message );
        this.onGameInit = null;
    }

    handleRoundResult( message ) { // Handles the result of a round //
        console.assert( message, "Null argument found on method", this, message );
        let previousUnitCount = this.playerStats.playerUnitCount;
        let previousPieces = this.pieces;
        this.applyRoundResult( message );
        this.spottedUnitIds = getSpottedUnitIds( Object.values( this.pieces ), previousPieces );
        if ( this.hasTooManyOrders ) this.orders = {}; // otherwise the same mistake would be repeated at each round. From now on all the pieces hold //
        this.hasTooManyOrders = false;
        this.updateOrders();
        this.planOrders();
        this.memory.save( this.orders, this.neutralGhosts );

        // Keep the selected pieces that are still friendly //
        let refreshed = {};
        for ( let unitId in this.selectedPieces ) {
            let piece = this.pieces[ unitId ];
            if ( piece && piece.isFriendly ) {
                refreshed[ unitId ] = piece;
            }
        }
        this.selectedPieces = refreshed;

        // Select the pieces that have just been captured, if their attacker was selected //
        for ( let i = 0; i < this.events.length; ++i ) {
            let event = this.events[ i ];
            if ( event.eventType === GameEvent.Type.Converted && event.attackerUnitId ) {
                let piece = this.pieces[ event.unitId ];
                if ( piece && piece.isFriendly && this.selectedPieces[ event.attackerUnitId ] ) {
                    this.selectedPieces[ piece.unitId ] = piece;
                }
            }
        }

        // Rerender the screen //
        this.rerender( true );
        this.renderStats( this.playerStats.playerUnitCount - previousUnitCount );
        this.renderTime();
    }

    handleGameOver( message ) { // Stops the game, and replaces the stats with the final banner //
        console.assert( message, "Null argument found on method", this, message );
        if ( this.isGameOverForPlayer ) return;
        this.isGameOverForPlayer = true;
        this.stopAutomaticPlay();
        this.recElement.innerHTML = "";
        this.replayButtonElement.hidden = !this.isRecorded;

        // Show the result //
        let labels = { "Victory": "You won", "Defeat": "You were converted", "Resignation": "You resigned" };
        let isVictory = ( message.result === "Victory" );
        this.statsElement.innerText = labels[ message.result ] + " · round " + message.finalStats.roundsPlayed;
        this.renderTime();
        this.resignButtonElement.disabled = true;
        this.statsElement.classList.add( isVictory ? "is-victory" : "is-defeat" );
    }

    rememberHoles( cellIds ) { // Adds some holes to those known already //
        console.assert( cellIds, "Null argument found on method", this, cellIds );
        for ( let i = 0; i < cellIds.length; ++i ) {
            this.holeCells[ cellIds[i] ] = true;
        }
    }

    applyRoundResult( result ) { // Updates the state of this game according to the result of a round //
        console.assert( result, "Null argument found on method", this, result );
        let play = this;
        this.roundNumber = result.roundNumber;
        this.playerStats = result.playerStats;

        // Update visibility //
        this.visibleCells = {};
        for ( let i = 0; i < result.visibleCells.length; ++i ) {
            this.visibleCells[ result.visibleCells[i] ] = true;
        }
        for ( let i = 0; i < result.visitedCells.length; ++i ) {
            this.visitedCells[ result.visitedCells[i] ] = true;
        }
        this.rememberHoles( result.visibleHoles );

        // Update pieces //
        this.spottedUnitIds = {};
        this.pieces = {};
        this.piecesByCell = {};
        for ( let i = 0; i < result.visibleUnits.length; ++i ) {
            let data = result.visibleUnits[ i ];
            let piece = new Piece( data );
            this.pieces[ piece.unitId ] = piece;
            let cellId = getCanonicalCoords( piece.x, piece.y, this.board.length, this.board.shape ).toString();
            this.piecesByCell[ cellId ] = piece;
        }

        // Update the neutral units seen in the past //
        this.neutralGhosts = getUpdatedGhosts( this.neutralGhosts, this.visibleCells, Object.keys( this.piecesByCell ).map( function( cellId ) {
            let piece = play.piecesByCell[ cellId ];
            return { unitId: piece.unitId, cellId: cellId, faction: piece.faction };
        } ) );

        // Update events, and find the friendly pieces that have been converted out of sight //
        this.events = result.events || [];
        this.eventsByUnit = {};
        this.lostPieces = {};
        for ( let i = 0; i < this.events.length; ++i ) {
            let event = this.events[ i ];
            this.eventsByUnit[ event.unitId ] = event;
            if ( event.previousFaction === Faction.Self && !this.pieces[ event.unitId ] ) {
                let cellId = getCanonicalCoords( event.toX, event.toY, this.board.length, this.board.shape ).toString();
                this.lostPieces[ cellId ] = event;
            }
        }
    }

    // LISTENERS //
    static onClickListener( event, play ) { // The listener for left-click events //
        if ( !play.isSelectionBoxDragging ) {
            let positionElement = event.target;
            if ( positionElement.tagName !== "LABEL" ) {
                positionElement = positionElement.parentElement;
            }
            if ( positionElement.children[2] && positionElement.children[2].id ) {
                let cellElement = positionElement.children[ 2 ];
                let position = play.positions[ cellElement.id ];

                // Check if the click has a special modifier or not //
                if ( position ) {
                    let isSpecialKey = isSelectionKeyPressed( event );
                    let piece = play.piecesByCell[ position.cellId ];
                    if ( !piece && !isSpecialKey ) {
                        // There is nothing in this cell //
                        play.unselectAllPieces();
                    } else if ( piece && piece.isFriendly ) {
                        if ( !isSpecialKey ) {
                            // Select this piece only //
                            play.selectedPieces = {};
                            play.selectedPieces[ piece.unitId ] = piece;
                        } else if ( play.selectedPieces[ piece.unitId ] ) {
                            // If it is selected, remove it from the selection //
                            delete play.selectedPieces[ piece.unitId ];
                        } else {
                            // If it is not selected, include it in the selection //
                            play.selectedPieces[ piece.unitId ] = piece;
                        }

                        // Rerender the screen //
                        play.rerender();
                    }
                }
            }
        } else {
            play.isSelectionBoxDragging = false;
        }
    }

    static onContextMenuListener( event, play ) { // The listener for right-click events: the selected pieces receive an order //
        let positionElement = event.target;
        if ( positionElement.tagName !== "LABEL" ) {
            positionElement = positionElement.parentElement;
        }
        if ( positionElement.children[2] && positionElement.children[2].id ) {
            let cellElement = positionElement.children[ 2 ];
            let position = play.positions[ cellElement.id ];

            // Create an order for the selected pieces //
            if ( position && position.type !== Position.Type.External ) {
                let targetPiece = play.piecesByCell[ position.cellId ];
                play.giveOrders( function( piece ) {
                    let isSamePiece = ( piece === targetPiece ); // in such a case, the piece must hold
                    return isSamePiece ? null : Order.createMove( position.cellX, position.cellY, targetPiece ? targetPiece.unitId : null );
                } );
            }

            // Set the right-click flag //
            play.isRightClick = true;
        }
    }
    static onMouseOverListener( event, play ) { // Hovering a border cell also highlights the internal cell it stands for, on the other side of the map //
        let positionElement = event.target.closest( "label" );
        let position = positionElement ? play.positions[ positionElement.getAttribute( "for" ) ] : null;
        let twinElement = ( position && position.type === Position.Type.Border ) ? document.getElementById( position.cellId ).parentElement : null;
        if ( play.hoveredTwinElement ) play.hoveredTwinElement.classList.remove( "is-twin-hovered" );
        if ( twinElement ) twinElement.classList.add( "is-twin-hovered" );
        play.hoveredTwinElement = twinElement;
    }
    static onMouseDownListener( event, play ) { // The listener for mouse-down events: the selection box starts here //
        play.selectionBoxX = event.pageX;
        play.selectionBoxY = event.pageY;

        // Forget the previous click: its last events may have arrived in another order, or outside the board //
        play.isRightClick = ( event.button === 2 );
        play.isSelectionBoxDragging = false;
    }
    static onMouseMoveListener( event, play ) { // The listener for mouse-move events: the selection box follows the mouse //
        if ( !play.isRightClick && play.selectionBoxX !== null ) {
            // Calculate the position and the size of the selection box //
            if ( play.selectionBoxX < event.pageX ) {
                play.selectionBoxElement.style.left = play.selectionBoxX + "px";
                play.selectionBoxElement.style.width = ( event.pageX - play.selectionBoxX ) + "px";
            } else {
                play.selectionBoxElement.style.left = event.pageX + "px";
                play.selectionBoxElement.style.width = ( play.selectionBoxX - event.pageX ) + "px";
            }
            if ( play.selectionBoxY < event.pageY ) {
                play.selectionBoxElement.style.top = play.selectionBoxY + "px";
                play.selectionBoxElement.style.height = ( event.pageY - play.selectionBoxY ) + "px";
            } else {
                play.selectionBoxElement.style.top = event.pageY + "px";
                play.selectionBoxElement.style.height = ( play.selectionBoxY - event.pageY ) + "px";
            }

            // Make the selection box visible //
            play.selectionBoxElement.style.visibility = "visible";
            if ( !play.isSelectionBoxDragging ) play.isSelectionBoxDragging = true;
        }
    }
    static onMouseUpListener( event, play ) { // The listener for mouse-up events: the pieces inside the selection box are selected //
        if ( !play.isRightClick && play.isSelectionBoxDragging ) {
            // Check if some friendly pieces have been selected or deselected //
            let isSpecialKey = isSelectionKeyPressed( event );
            let selectedPieces = isSpecialKey ? play.selectedPieces : {}; // without a special key, the new selection replaces the previous one
            let selectionRectangle = play.selectionBoxElement.getBoundingClientRect();
            let elements = document.getElementsByClassName( "is-piece is-friendly" );
            for ( let element of elements ) {
                let positionElement = element.parentElement;
                if ( positionElement.classList.contains( Position.Type.Internal ) ) {
                    let elementRectangle = element.getBoundingClientRect();
                    if ( /* isOverlapping = isHorizontalOverlapping && isVerticalOverlapping */
                        /* isHorizontalOverlapping = */(selectionRectangle.left < elementRectangle.left + elementRectangle.width*0.77 && elementRectangle.left + elementRectangle.width*0.23 < selectionRectangle.right) &&
                        /* isVerticalOverlapping = */(selectionRectangle.top < elementRectangle.top + elementRectangle.height*0.77 && elementRectangle.top + elementRectangle.height*0.23 < selectionRectangle.bottom)
                    ) {
                        let selectedUnitId = element.dataset.unitId;
                        let piece = play.pieces[ selectedUnitId ];
                        if ( piece && piece.isFriendly ) {
                            if ( selectedPieces[ selectedUnitId ] ) {
                                delete selectedPieces[ selectedUnitId ];
                            } else {
                                selectedPieces[ selectedUnitId ] = piece;
                            }
                        }
                    }
                }
            }

            // Set the selection and rerender //
            play.selectedPieces = selectedPieces;
            play.rerender();
        }

        // Reset the selection box //
        play.selectionBoxElement.style.visibility = "hidden";
        play.isRightClick = false;
        play.selectionBoxX = null;
        play.selectionBoxY = null;
    }

    // RENDERING //
    firstRender() { // Renders the empty board on the screen //
        // Remove the previous listeners, if any //
        if ( this.#listenerAbort ) this.#listenerAbort.abort();
        this.#listenerAbort = new AbortController();
        let signal = this.#listenerAbort.signal;

        // Instantiate all the positions in the board //
        let rows = this.board.createRows();
        this.positions = {};
        rows.flat().forEach( function( position ) {
            this.positions[ position.id ] = position;
        }, this );

        // Include some listeners related to the mouse //
        let play = this;
        this.boardElement.addEventListener( "mousedown", function( event ) {
            Play.onMouseDownListener( event, play );
            event.preventDefault();
        }, { signal: signal } );
        this.boardElement.addEventListener( "mouseover", function( event ) {
            Play.onMouseOverListener( event, play );
        }, { signal: signal } );
        this.boardElement.addEventListener( "mousemove", function( event ) {
            Play.onMouseMoveListener( event, play );
            event.preventDefault();
        }, { signal: signal } );
        window.addEventListener( "mouseup", function( event ) {
            Play.onMouseUpListener( event, play );
            event.preventDefault();
        }, { signal: signal } );
        this.boardElement.addEventListener( "click", function( event ) {
            Play.onClickListener( event, play );
            event.preventDefault();
        }, { signal: signal } );
        this.boardElement.addEventListener( "contextmenu", function( event ) {
            Play.onContextMenuListener( event, play );
            event.preventDefault();
        }, { signal: signal } );

        // Put the board and the selection box on the screen //
        this.selectionBoxElement = document.createElement( "div" );
        this.selectionBoxElement.classList.add( "is-selection-box" );
        this.boardElement.classList.toggle( "is-two-way", !!this.cheats.ShowIntents ); // the orders of all the players are shown
        this.boardElement.replaceChildren( this.selectionBoxElement, createBoardElement( rows, this.showCoords ) );

        this.rerender( true );
    }

    rerender( isNewRound ) { // Changes the relevant elements of the current screen //
        for ( let positionId in this.positions ) {
            let position = this.positions[ positionId ];
            let htmlPosition = document.getElementById( position.id );
            let positionElement = htmlPosition.parentElement;
            let stepElement = positionElement.children[ 0 ];
            let unitElement = positionElement.children[ 1 ];
            let cellElement = positionElement.children[ 2 ];

            let isVisible = this.visibleCells[ position.cellId ] || this.cheats.NoFogOfWar;

            // Update the cell, and clear it if there is nothing inside //
            if ( isNewRound ) {
                let isDiscovered = position.renderType( positionElement );
                setOutcome( positionElement, null );
                if ( isDiscovered ) playAnimation( cellElement, "anim-discovered" );
                let piece = this.piecesByCell[ position.cellId ];
                if ( !piece || unitElement.classList.contains( "is-ghost" ) ) {
                    clearPiece( unitElement, stepElement );
                }

                if ( this.visitedCells[ position.cellId ] && !cellElement.classList.contains("was-visited") ) {
                    cellElement.classList.add( "was-visited" );
                }
                if ( isVisible ) {
                    if ( !cellElement.classList.contains("is-visible") ) cellElement.classList.add( "is-visible" );
                } else {
                    if ( cellElement.classList.contains("is-visible") ) cellElement.classList.remove( "is-visible" );
                }
                positionElement.classList.toggle( "is-near", position.isNearOwnPiece( this.piecesByCell ) );
            }

            if ( isVisible && (position.type === Position.Type.Internal || position.type === Position.Type.Border) ) {
                let piece = this.piecesByCell[ position.cellId ];
                if ( piece ) {
                    // Show who this piece is, and whose it is //
                    if ( isNewRound ) {
                        unitElement.dataset.label = piece.unitId;
                        unitElement.dataset.unitId = piece.unitId;
                        unitElement.classList.add( "is-piece" );

                        // The faction decides the look of the piece, while is-friendly decides if it can be selected //
                        setFactionClass( unitElement, piece.faction );
                        setProperties( unitElement, piece.properties );
                        unitElement.classList.toggle( "is-friendly", piece.isFriendly );
                    }

                    // Show if it is selected //
                    let isSelected = !!this.selectedPieces[ piece.unitId ] && piece.isFriendly;
                    if ( isSelected && !isNewRound && !unitElement.classList.contains( "is-selected" ) ) playAnimation( unitElement, "anim-selected" );
                    unitElement.classList.toggle( "is-selected", isSelected );

                    // Show what it is about to do, if the player knows it //
                    let isOrderKnown = piece.isFriendly || !!this.cheats.ShowIntents;
                    let nextDirection = piece.isFriendly ? piece.nextDirection : piece.currentIntentDirection;
                    setArrow( stepElement, isOrderKnown ? nextDirection : null );

                    // Show what has just happened to it //
                    if ( isNewRound ) {
                        if ( this.spottedUnitIds[ piece.unitId ] ) playSpottedAnimation( piece.faction, cellElement );
                        let event = this.eventsByUnit[ piece.unitId ];
                        if ( event ) {
                            setOutcome( positionElement, event.eventType, event.direction, event.previousFaction, isOrderKnown );
                            playEventAnimation( event.eventType, event.direction, piece.faction, event.previousFaction, unitElement, stepElement );

                            // Highlight the contested cell, if it is empty //
                            if ( GameEvent.isDenied( event.eventType ) ) {
                                let contestedCellId = getCanonicalCoords( event.toX, event.toY, this.board.length, this.board.shape ).toString();
                                if ( !this.piecesByCell[ contestedCellId ] ) playContestedAnimation( contestedCellId );
                            }
                        }
                    }
                }
            } else if ( isNewRound && !isVisible ) {
                // Show the ghosts: units that are not visible, but the player knows something about them //
                let lostEvent = this.lostPieces[ position.cellId ];
                let ghostUnitId = this.neutralGhosts[ position.cellId ];
                if ( lostEvent ) {
                    renderGhost( lostEvent.unitId, lostEvent.unitId, lostEvent.newFaction, unitElement, stepElement );
                    setOutcome( positionElement, lostEvent.eventType, null, lostEvent.previousFaction, false );
                    playEventAnimation( lostEvent.eventType, lostEvent.direction, lostEvent.newFaction, lostEvent.previousFaction, unitElement, stepElement );
                } else if ( ghostUnitId ) {
                    renderGhost( ghostUnitId, ghostUnitId, Faction.Neutral, unitElement, stepElement );
                }
            }
        }
    }

    // ORDERS //
    submitCommands() { // Sends the next step of each piece to the server. The pieces without a command will hold //
        if ( !this.playerId || !this.connection || this.isGameOverForPlayer || this.isWaitingForServer ) return; // the game has not started yet, or there is no server, or the game is over, or the last round is not resolved yet

        // Create one command for each piece that is about to move //
        let commands = [];
        for ( let unitId in this.orders ) {
            let piece = this.pieces[ unitId ];
            let order = this.orders[ unitId ];
            if ( piece.nextDirection ) {
                let increment = directionIncrements[ piece.nextDirection ];
                if ( order.type === Order.Type.March ) {
                    commands.push( new Command( unitId, "March", null, null, increment[0], increment[1] ) );
                } else {
                    commands.push( new Command( unitId, "Move", piece.x + increment[0], piece.y + increment[1] ) );
                }
                order.direction = piece.nextDirection;
            }
        }

        // Send all of them //
        this.hasTooManyOrders = commands.length > ( this.playerStats.ordersLimit ?? Infinity );
        this.sendMessage({
            type: "SubmitCommands",
            roundNumber: this.roundNumber,
            commands: commands
        });
    }
    resign() { // Gives up. The server lets a computer player take the place of this player //
        if ( !this.playerId || !this.connection || this.isGameOverForPlayer ) return;
        this.stopAutomaticPlay();
        this.sendMessage( { type: "Resign" } );
    }
    giveOrders( getOrder ) { // Gives a new standing order to each selected piece. The argument is a function that gets a piece and returns its order, or null to hold //
        console.assert( getOrder, "Null argument found on method", this, getOrder );
        for ( let unitId in this.selectedPieces ) {
            let order = getOrder( this.selectedPieces[ unitId ] );
            if ( order ) {
                this.orders[ unitId ] = order;
            } else {
                delete this.orders[ unitId ];
            }
        }
        this.planOrders();
        this.memory.save( this.orders, this.neutralGhosts );
        this.rerender();
    }
    updateOrders() { // Updates the standing orders according to what happened during the last round //
        // A captured piece inherits the order of its attacker. If it was the target of that order, then it marches in the same direction //
        for ( let i = 0; i < this.events.length; ++i ) {
            let event = this.events[ i ];
            let piece = this.pieces[ event.unitId ];
            if ( event.eventType === GameEvent.Type.Converted && piece && piece.isFriendly ) {
                let attackerOrder = this.orders[ event.attackerUnitId ];
                let hasOtherTarget = attackerOrder && attackerOrder.type === Order.Type.Move && attackerOrder.targetUnitId !== piece.unitId && !( attackerOrder.targetX === piece.x && attackerOrder.targetY === piece.y );
                this.orders[ piece.unitId ] = hasOtherTarget ? Order.createMove( attackerOrder.targetX, attackerOrder.targetY, attackerOrder.targetUnitId ) : Order.createMarch( event.direction );
            }
        }

        // Update all the other orders //
        for ( let unitId in this.orders ) {
            let piece = this.pieces[ unitId ];
            let order = this.orders[ unitId ];
            if ( !piece || !piece.isFriendly ) {
                // This piece has been lost //
                delete this.orders[ unitId ];
            } else if ( order.type === Order.Type.Move ) {
                // Follow the target unit. If it is not visible anymore, go where it was seen the last time and follow whoever is there //
                let targetPiece = this.pieces[ order.targetUnitId ] || this.piecesByCell[ [order.targetX,order.targetY].toString() ];
                if ( targetPiece && targetPiece !== piece ) {
                    order.targetX = targetPiece.x;
                    order.targetY = targetPiece.y;
                    order.targetUnitId = targetPiece.unitId;
                } else {
                    order.targetUnitId = null;
                }

                // Once the target is reached, keep marching in the same direction. Holes cannot be reached, so they only give a direction //
                let isReached = ( piece.x === order.targetX && piece.y === order.targetY );
                let isHole = this.holeCells[ [order.targetX,order.targetY].toString() ];
                if ( order.direction && (isReached || isHole) ) {
                    this.orders[ unitId ] = Order.createMarch( order.direction );
                }
            }
        }
    }
    planOrders() { // Decides the next step of each friendly piece //
        // Find where each piece is going //
        let travellers = [];
        for ( let unitId in this.orders ) {
            let piece = this.pieces[ unitId ];
            let order = this.orders[ unitId ];
            let targetX = order.targetX;
            let targetY = order.targetY;
            if ( order.type === Order.Type.March ) {
                /* The target of a marching piece is the next cell */
                targetX = piece.x + directionIncrements[ order.direction ][ 0 ];
                targetY = piece.y + directionIncrements[ order.direction ][ 1 ];
            }
            travellers.push( { unitId: unitId, x: piece.x, y: piece.y, targetX: targetX, targetY: targetY } );
        }

        // Find the pieces that can be attacked //
        let hostileCells = {};
        for ( let cellId in this.piecesByCell ) {
            if ( !this.piecesByCell[ cellId ].isFriendly ) hostileCells[ cellId ] = true;
        }

        // Move all of them without letting them block each other //
        let unitIdToDirection = Pathfinder.getNextDirections( travellers, this.board, hostileCells );
        for ( let unitId in this.pieces ) {
            this.pieces[ unitId ].nextDirection = unitIdToDirection[ unitId ] || null;
        }
        this.renderOrdersNumber();
    }

    // AUTOMATIC PLAY //
    setAutomaticPlay( intervalMs ) { // Starts the automatic play, or stops it if it is already running //
        if ( this.isGameOverForPlayer || !this.connection ) return;
        if ( !this.automaticPlay ) {
            let play = this;
            let speed = ( intervalMs !== undefined ) ? intervalMs : ( this.autoPlaySpeed || 2000 );
            if ( speed <= 0 ) {
                // Play as fast as possible: each round starts as soon as the previous one is over //
                let step = function() {
                    if ( !play.automaticPlay ) return;
                    play.submitCommands();
                    if ( play.automaticPlay ) play.automaticPlay = setTimeout( step, 0 ); // the game may have ended in the meanwhile
                };
                play.automaticPlay = setTimeout( step, 0 );
            } else {
                this.automaticPlay = setInterval( function() {
                    play.submitCommands();
                }, speed );
            }
            this.playToggleButtonElement.value = "Pause ⏸";
            this.playToggleButtonElement.classList.add( "is-playing" );
        } else {
            this.stopAutomaticPlay();
        }
    }
    stopAutomaticPlay() { // Stops the automatic play, if it is running //
        clearInterval( this.automaticPlay );
        clearTimeout( this.automaticPlay );
        this.automaticPlay = null;
        this.playToggleButtonElement.value = "Play ▶";
        this.playToggleButtonElement.classList.remove( "is-playing" );
    }

    // HEADER //
    renderStats( change ) { // Shows how many pieces the player has. The argument is how many of them were gained (or lost, if negative) during the last round //
        console.assert( Number.isInteger( change ), "Invalid argument found on method", this, change );
        let countElement = document.createElement( "strong" );
        countElement.textContent = this.playerStats.playerUnitCount;
        this.statsElement.replaceChildren( "You own ", countElement, " of " + this.playerStats.totalUnitCount );
        if ( change !== 0 ) {
            let changeElement = document.createElement( "em" );
            changeElement.className = change > 0 ? "is-gain" : "is-loss";
            changeElement.textContent = ( change > 0 ? "+" : "−" ) + Math.abs( change );
            this.statsElement.append( changeElement );
        }
        for ( let name in this.playerProperties ) {
            let valueElement = document.createElement( "strong" );
            valueElement.textContent = this.playerStats.properties[ name ];
            this.statsElement.append( " · " + this.playerProperties[ name ].title + " ", valueElement );
        }
        this.ordersElement = null;
        if ( ( this.playerStats.ordersLimit ?? null ) !== null ) {
            this.ordersElement = document.createElement( "strong" );
            this.statsElement.append( " · Orders ", this.ordersElement );
            this.renderOrdersNumber();
        }
    }
    renderOrdersNumber() { // Shows how many pieces are about to go, with a warning if they are too many. Only if the module limits them //
        if ( !this.ordersElement ) return;
        let ordersNumber = Object.values( this.pieces ).filter( function( piece ) { return piece.nextDirection; } ).length;
        this.ordersElement.textContent = ordersNumber;
        this.ordersElement.classList.toggle( "is-loss", ordersNumber > this.playerStats.ordersLimit );
    }
    renderTime( note ) { // Shows the number of the round, followed by an optional note //
        let numberElement = document.createElement( "strong" );
        numberElement.textContent = Math.max( 1, this.roundNumber );
        this.timeElement.replaceChildren( "Round ", numberElement, note || "" );
    }

    // SELECTED PIECES //
    selectFirstPiece() { // Selects the first friendly piece, so that the game can be played with the keyboard straightaway //
        let firstPiece = Object.values( this.pieces ).find( function( piece ) { return piece.isFriendly; } );
        this.selectedPieces = {};
        if ( firstPiece ) this.selectedPieces[ firstPiece.unitId ] = firstPiece;
    }
    unselectAllPieces() { // Clears the selection //
        this.selectedPieces = {};
        this.rerender();
    }
    selectAllPieces() { // Selects all the friendly pieces //
        this.selectedPieces = {};
        for ( let unitId in this.pieces ) {
            let piece = this.pieces[ unitId ];
            if ( piece.isFriendly ) {
                this.selectedPieces[ unitId ] = piece;
            }
        }
        this.rerender();
    }
    setHoldCommands() { // Puts every selected piece on hold //
        this.giveOrders( function( piece ) { return null; } );
    }
    areAllSelectedOnHold() { // Checks if there are some selected pieces and all of them are on hold //
        let play = this;
        let selectedUnitIds = Object.keys( this.selectedPieces );
        return selectedUnitIds.length > 0 && selectedUnitIds.every( function( unitId ) { return !play.orders[ unitId ]; } );
    }
    rotateCommands( rotate, directionFromHold ) { // Rotates the direction of every selected piece //
        console.assert( rotate && directionFromHold, "Null argument found on method", this, rotate, directionFromHold );
        /* When all the selected pieces are on hold, they all start marching in the same direction */
        let play = this;
        let areAllOnHold = this.areAllSelectedOnHold();
        this.giveOrders( function( piece ) {
            let order = play.orders[ piece.unitId ];
            let direction = piece.nextDirection || ( order && order.direction ) || StepDirection.NorthEast;
            return Order.createMarch( areAllOnHold ? directionFromHold : rotate( direction ) );
        } );
    }
    rotateCommandsCCW() { // Rotates the direction of every selected piece in anti-clockwise order //
        this.rotateCommands( rotateDirectionCCW, StepDirection.NorthWest );
    }
    rotateCommandsCW() { // Rotates the direction of every selected piece in clockwise order //
        this.rotateCommands( rotateDirectionCW, StepDirection.NorthEast );
    }
}

// WINDOW //

let play; // the game of this page. It can be inspected from the console of the browser

function isSelectionKeyPressed( event ) { // Checks if the player is holding a key that changes the selection instead of replacing it. On a Mac it is Cmd, because Ctrl and a click are the same as a right-click //
    console.assert( event, "Null argument found on function", event );
    return event.ctrlKey || event.metaKey || event.altKey || event.shiftKey;
}

const obsoleteParameters = [ "players", "names", "length", "shape", "dof", "pattern", "unknownHoles", "mirroredViews", "speed", "cheats", "record", "seed" ]; // parameters that belong to the server

function getURLWithParameters( nameToValue ) { // Gets the URL of this page with some different parameters. A null value removes the parameter //
    console.assert( nameToValue, "Null argument found on function", nameToValue );
    let params = { ...Object.fromEntries( new URLSearchParams( window.location.search ) ), ...nameToValue };
    for ( let name in params ) {
        if ( params[ name ] === null || obsoleteParameters.includes( name ) ) delete params[ name ];
    }
    return window.location.pathname + getSearch( params );
}

function contactServer( server, canOpenPage, onOpen, onFail ) { // Contacts a server. If it is the one of this browser, its page can be opened when needed. In case of failure, the reason is given //
    console.assert( server && onOpen && onFail, "Null argument found on function", server, onOpen, onFail );
    openConnection( server, onOpen, function() {
        if ( server !== LocalConnection.ADDRESS ) {
            onFail( "There is no answer from " + server );
        } else if ( !canOpenPage ) {
            onFail( "The server is not running, so its games are gone. Click on \"Play locally\" to start it again" );
        } else if ( !window.open( "server_cli.html", "_blank" ) ) {
            onFail( "The browser has blocked the page of the server: please allow pop-ups, or open server_cli.html in another tab" );
        } else {
            LocalConnection.open( 10000, onOpen, function() {
                onFail( "The server is not answering" );
            } );
        }
    } );
}

function getConnectLabel( server ) { // Gets the label of the button that starts the game: it says what is going to happen with the server written by the player //
    console.assert( typeof server === "string", "Invalid argument found on function", server );
    return [ "", LocalConnection.ADDRESS ].includes( server.trim() ) ? "Play locally" : "Connect";
}

function getPlayerName() { // Gets the name chosen by the player in the past. It is null if the player has never been asked, and empty if the player does not want any //
    try {
        return window.localStorage.getItem( "minrts:name" );
    } catch ( e ) {
        return ""; /* the storage is forbidden */
    }
}
function setPlayerName( name ) { // Remembers the name chosen by the player, for all the next games //
    console.assert( typeof name === "string", "Invalid argument found on function", name );
    try {
        window.localStorage.setItem( "minrts:name", name );
    } catch ( e ) {
        /* The storage is forbidden: the name is valid for this game only */
    }
}

window.onload = function() {
    // Find the elements of the page //
    const titleElement            = document.getElementById( "titleElement" );
    const boardElement            = document.getElementById( "boardElement" );
    const playToggleButtonElement = document.getElementById( "playToggleButtonElement" );
    const statsElement            = document.getElementById( "statsElement" );
    const timeElement             = document.getElementById( "timeElement" );
    const recElement              = document.getElementById( "recElement" );
    const replayButtonElement     = document.getElementById( "replayButtonElement" );
    const resignButtonElement     = document.getElementById( "resignButtonElement" );
    const newGameButtonElement    = document.getElementById( "newGameButtonElement" );
    const tipsButtonElement       = document.getElementById( "tipsButtonElement" );
    const serverFormElement       = document.getElementById( "serverFormElement" );
    const nameElement             = document.getElementById( "nameElement" );
    const serverElement           = document.getElementById( "serverElement" );
    const gameIdElement           = document.getElementById( "gameIdElement" );
    const connectButtonElement    = document.getElementById( "connectButtonElement" );
    const noticeElement           = document.getElementById( "noticeElement" );

    // Prepare the game //
    const params = new URLSearchParams( window.location.search );
    const currentPlay = new Play( boardElement, statsElement, timeElement, recElement, playToggleButtonElement, replayButtonElement, resignButtonElement );
    play = currentPlay;
    currentPlay.showCoords = ( params.get( "showCoords" ) === "true" );
    let instructionsURL = "modules/standard/instructions.html"; // the page "How To Play", until the server tells which module it is

    function showServerForm( server, gameId, notice ) { // Asks the player which server to use //
        serverElement.value = ( server && server !== LocalConnection.ADDRESS ) ? server : "";
        gameIdElement.value = gameId || "";
        nameElement.value = getPlayerName() || "";
        noticeElement.innerText = notice || "";
        connectButtonElement.value = getConnectLabel( serverElement.value );
        connectButtonElement.disabled = false;
        serverFormElement.hidden = false;
        connectButtonElement.focus();
    }

    function connect( server, gameId, name, canOpenPage ) { // Joins a game on some server, or starts a new one if there is no ID //
        connectButtonElement.disabled = true;
        noticeElement.innerText = "Connecting…";
        contactServer( server, canOpenPage, function( connection ) {
            currentPlay.onStartFailed = function( reason ) {
                showServerForm( server, null, reason );
            };
            currentPlay.onGameInit = function( message ) {
                // Write the identity of the game in the URL, so that refreshing the page resumes it //
                try {
                    window.history.replaceState( null, "", getURLWithParameters( { server: server, gameId: message.gameId } ) );
                } catch ( e ) {
                    console.warn( "This game cannot be resumed after refreshing the page (" + e.message + ")" );
                }
                startPlaying( message );
            };
            currentPlay.start( connection, gameId, name );
        }, function( reason ) {
            // The games of this browser disappear together with their server //
            showServerForm( server, server === LocalConnection.ADDRESS ? null : gameId, reason );
        } );
    }

    function startPlaying( message ) { // Lets the player use the board, as the server has decided //
        // Take the looks of the module //
        wearModule( message.module );
        document.title = titleElement.textContent = message.module.title;
        if ( /^[\w-]+\/[\w-]+\.html$/.test( message.module.instructions ) ) instructionsURL = "modules/" + message.module.instructions; /* the server cannot lead anywhere else */

        serverFormElement.hidden = true;
        playToggleButtonElement.disabled = false;
        newGameButtonElement.disabled = false;
        resignButtonElement.disabled = false;
        recElement.innerHTML = message.isRecorded ? "REC ●" : "";
        document.onkeydown = onKeyDown;

        // Play automatically if the server has a speed //
        if ( message.speed !== null ) {
            currentPlay.autoPlaySpeed = message.speed;
            currentPlay.setAutomaticPlay( message.speed );
        }
    }

    // Go straight to the game if the URL tells where it is, otherwise ask the player //
    const server = params.get( "server" );
    const gameId = params.get( "gameId" );
    const name = getPlayerName();
    if ( server && server !== LocalConnection.ADDRESS && name === null ) {
        showServerForm( server, gameId, "Choose your name, if you like, then connect" );
        nameElement.focus();
    } else if ( server || gameId ) {
        connect( server || LocalConnection.ADDRESS, gameId, name, false );
    } else {
        let hasObsoleteParameters = obsoleteParameters.some( function( name ) { return params.has( name ); } );
        showServerForm( null, null, hasObsoleteParameters ? "The options of the game are not in the address of this page anymore: they are up to the server" : "" );
    }

    // Include all the listeners //
    serverElement.addEventListener( "input", function() {
        connectButtonElement.value = getConnectLabel( serverElement.value );
    }, false );
    serverFormElement.addEventListener( "submit", function( event ) {
        event.preventDefault();
        let name = nameElement.value.trim();
        setPlayerName( name );
        connect( serverElement.value.trim() || LocalConnection.ADDRESS, gameIdElement.value.trim(), name, true );
    }, false );
    window.addEventListener( "pagehide", function() {
        currentPlay.stop();
    }, false );
    window.addEventListener( "pageshow", function( event ) {
        // The browser may show a page left in the past without loading it again, but its conversation with the server is over //
        if ( event.persisted ) window.location.reload();
    }, false );
    playToggleButtonElement.addEventListener( "click", function( event ) {
        currentPlay.setAutomaticPlay();
    }, false );
    resignButtonElement.addEventListener( "click", function( event ) {
        // The first click asks for confirmation, for a few seconds //
        if ( resignButtonElement.classList.contains( "is-confirming" ) ) {
            showResignConfirmation( false );
            currentPlay.resign();
        } else {
            showResignConfirmation( true );
            setTimeout( showResignConfirmation, 3000, false );
        }
    }, false );
    replayButtonElement.addEventListener( "click", function( event ) {
        let params = new URLSearchParams( window.location.search );
        window.open( "replay.html" + getSearch( { server: params.get( "server" ), gameId: params.get( "gameId" ) } ), "_blank" );
    }, false );
    newGameButtonElement.addEventListener( "click", function( event ) {
        // Without an identity in the URL, the page starts a new game on the same server. The previous one is still available through the back button of the browser //
        window.location.href = getURLWithParameters( { gameId: null } );
    }, false );
    tipsButtonElement.addEventListener( "click", function( event ) {
        window.open( instructionsURL, "_blank" );
    }, false );

    function showResignConfirmation( isConfirming ) { // Changes the button between its normal state and the request for confirmation //
        resignButtonElement.classList.toggle( "is-confirming", isConfirming );
        resignButtonElement.value = isConfirming ? "Click again to resign" : "Resign";
    }

    function onKeyDown( event ) { // The listener for the keyboard //
        let isShortcut = event.ctrlKey || event.metaKey || event.altKey; // the browser has its own shortcuts, such as Ctrl+P
        if ( isShortcut && event.key.toLowerCase() !== "a" ) return;
        switch( event.key ) {
            case " ": case "p": case "P":
                currentPlay.setAutomaticPlay();
                break;
            case "h": case "H":
                currentPlay.submitCommands();
                break;
            case "a": case "A":
                if ( !isSelectionKeyPressed( event ) ) return;
                currentPlay.selectAllPieces();
                break;
            case "Escape":
                currentPlay.unselectAllPieces();
                break;
            case "ArrowUp": case "ArrowDown":
                currentPlay.setHoldCommands();
                break;
            case "ArrowLeft":
                currentPlay.rotateCommandsCCW();
                break;
            case "ArrowRight":
                currentPlay.rotateCommandsCW();
                break;
            default:
                return;
        }
        event.preventDefault(); // otherwise the browser would also scroll the page, or select its text
    }
}
