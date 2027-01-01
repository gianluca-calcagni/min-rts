"use strict";

// Server-side controllers — they manage the games, and they communicate through messages only.
// Loaded by the server, either in its page (server_cli.html) or in Node.js (server_cli.js), after utils.js, domain.js, bots.js, and gameSettings.js.

// CLASSES //

class ServerController { // Manages one game. It does not know who is connected: that is up to GameServer //
    // INSTANCE PROPERTIES //
    game;                      // the Game instance
    gameId;                    // UUID for this game
    unknownHoles;              // true if the players must discover the holes by themselves
    seed;                      // start of the random numbers of this game
    speed;                     // milliseconds between two rounds suggested to the players, or null if they start on pause
    recorder;                  // object with the methods write( line ) and close(), or null if there is nothing (else) to record
    isRecorded;                // true if this game has a recording, either complete or not
    remotePlayerIds;           // list of the IDs of the players that connect to the server
    pendingCommands = {};      // map: playerId → commands for the next round, until all the remote players have sent theirs
    waitingTime = null;        // time when some player started to wait for the others during this round, or null if nobody is waiting
    isReminderSent = false;    // true if the late players know that the others are waiting for them
    bots;                      // map: playerId → Bot
    roundEvents = [];          // list of GameEvent of the last round, in global coordinates
    #isHeaderWritten = false;  // true if the recording contains the start of the game
    #recordedModule;           // the last GameModule mentioned in the recording
    #sendMessage;              // function that delivers a message to a remote player, given the message and the ID of the player

    // CONSTRUCTOR //
    constructor( sendMessage, recorder = null ) {
        console.assert( sendMessage, "Null argument found on constructor", sendMessage );
        this.#sendMessage = sendMessage;
        this.recorder = recorder;
        this.isRecorded = !!recorder;
    }

    // METHODS //

    startGame( config ) { // Start the game with some options, given by GameSettings.getGameConfig() //
        // Create gamers from the player definitions. Their IDs depend on their seats only //
        let gamers = [];
        Gamer.counter = 0;
        config.players.forEach( function( playerDef ) {
            gamers.push( new Gamer( playerDef.name, playerDef.type ) );
        });

        // Create the map //
        let position = config.position; // where the units and the holes are, or null if it is up to the seed
        let mapConfig = position ? position.config : config.mapConfig || {};
        let map = new Map(
            mapConfig.length || 9,
            mapConfig.shape || Map.Shape.Hexagon,
            mapConfig.degreesOfFreedom || Map.DegreesOfFreedom.Six
        );

        // Create the game (with optional seed for deterministic PRNG) //
        let resourcePattern = position ? Game.Pattern.Empty : config.resourcePattern || Game.Pattern.Kaleido;
        let seed = config.seed;
        this.game = new Game( gamers, map, resourcePattern, seed, config.module, config.carvings, config.tuning );
        if ( position ) this.game.setPosition( position );
        if ( config.mirroredViews ) this.game.mirrorPlayers();
        this.gameId = config.gameId || generateUUID();
        this.unknownHoles = !!config.unknownHoles;
        this.seed = seed;
        this.speed = Number.isInteger( config.speed ) ? config.speed : null;
        this.game.cheats = { ...config.cheats };
        this.remotePlayerIds = gamers.filter( function( gamer ) {
            return Gamer.isRemoteType( gamer.type );
        } ).map( function( gamer ) {
            return gamer.id;
        } );

        // Run round 0 (initialization round — no intents to resolve) //
        this.game.playNextRound();

        // Create the computer players: they receive the same messages as any other player //
        this.bots = {};
        for ( let playerId in this.game.players ) {
            if ( Bot.Type[ this.game.players[ playerId ].type ] ) this.createBot( playerId );
        }
        this.applyBotCommands();

        this.sendCurrentStates();
    }

    createBot( playerId ) { // Create the computer player that controls some units //
        console.assert( playerId, "Null argument found on method", this, playerId );
        let botSeed = Math.floor( this.game.rng.next() * 0x7FFFFFFF );
        this.bots[ playerId ] = new Bot( this.game.players[ playerId ].type, botSeed, this.buildGameInit( playerId ), this.game.module.getLayersOfModel.bind( this.game.module ) );
    }

    setPlayerName( playerId, name ) { // Give a name to a player. The recording contains the names at the first round //
        console.assert( playerId && name, "Null argument found on method", this, playerId, name );
        this.game.players[ playerId ].name = name;
    }

    replacePlayer( playerId, botType ) { // Let a computer player take the place of a remote player, from this round until the end. The others cannot tell the difference //
        console.assert( this.remotePlayerIds.includes( playerId ) && Bot.Type[ botType ], "Invalid argument found on method", playerId, botType );
        this.remotePlayerIds = this.remotePlayerIds.filter( function( remotePlayerId ) { return remotePlayerId !== playerId; } );
        this.withdrawCommands( playerId );
        this.game.players[ playerId ].type = botType;
        this.createBot( playerId );
        this.applyBotCommandsOf( playerId );

        // The others may have been waiting for this player only //
        if ( this.isOver() ) {
            this.closeRecording();
        } else {
            this.playRoundIfReady();
        }
    }

    sendCurrentStates() { // Send the current state to all the remote players //
        this.remotePlayerIds.forEach( this.sendCurrentState, this );
    }

    sendCurrentState( playerId ) { // Send everything that a remote player needs to start the game, or to resume it //
        console.assert( playerId, "Null argument found on method", this, playerId );
        this.#sendMessage( this.buildGameInit( playerId ), playerId );
        if ( this.isOverForPlayer( playerId ) ) this.sendGameOver( playerId );
    }

    buildGameInit( playerId ) { // Build a GameInit message for a specific player, in its local coordinates //
        console.assert( playerId, "Null argument found on method", this, playerId );
        let gamer = this.game.players[ playerId ];
        let map = this.game.map;
        let holeCells = this.getKnownHoles( playerId ).map( function( cell ) {
            return globalToLocal( cell.x, cell.y, gamer, map.length, map.shape ).toString();
        } );
        return {
            type: "GameInit",
            gameId: this.gameId,
            playerId: playerId,
            module: this.game.module.getDescription(),
            mapConfig: {
                length: map.length,
                shape: getLocalShape( map.shape, gamer ),
                diameter: map.diameter,
                degreesOfFreedom: map.degreesOfFreedom
            },
            holeCells: holeCells,
            cheats: this.getCheats( playerId ),
            speed: this.speed,
            isRecorded: this.isRecorded,
            initialState: this.buildRoundResult( playerId, false )
        };
    }

    areAllHolesKnown( playerId ) { // Check if a player knows all the holes since the beginning //
        console.assert( playerId, "Null argument found on method", this, playerId );
        return !this.unknownHoles || !!this.getCheats( playerId )[ Game.Cheat.NoFogOfWar ];
    }

    getKnownHoles( playerId ) { // Get the holes that a player knows: either all of them, or only those discovered so far //
        console.assert( playerId, "Null argument found on method", this, playerId );
        let areAllKnown = this.areAllHolesKnown( playerId );
        return Object.values( this.game.map.cells ).filter( function( cell ) {
            return cell.isHole && ( areAllKnown || cell.visitingPlayers[ playerId ] );
        } );
    }

    getCheats( playerId ) { // Get the cheats that are available to a player. The computer players never cheat //
        console.assert( playerId, "Null argument found on method", this, playerId );
        return Bot.Type[ this.game.players[ playerId ].type ] ? {} : this.game.cheats;
    }

    setCheat( cheat, isOn ) { // Turn a cheat on or off during the game //
        console.assert( cheat, "Null argument found on method", this, cheat );
        this.game.cheats[ cheat ] = isOn;
        /* The players receive a new state, so they decide their commands again */
        this.forgetCommands();
        this.sendCurrentStates();
    }

    forgetCommands() { // Forget all the commands that have been sent for this round //
        this.pendingCommands = {};
        this.waitingTime = null;
        this.isReminderSent = false;
    }

    withdrawCommands( playerId ) { // Forget the commands of a player that has left. The game is paused until that player comes back //
        console.assert( playerId, "Null argument found on method", this, playerId );
        delete this.pendingCommands[ playerId ];
        if ( Object.keys( this.pendingCommands ).length === 0 ) this.forgetCommands();
    }

    handleSubmitCommands( message ) { // Collect the commands of a player for the next round //
        console.assert( message, "Null argument found on method", this, message );
        let playerId = message.playerId;
        if ( !this.remotePlayerIds.includes( playerId ) ) {
            console.error( "ServerController: unknown player", playerId );
            return;
        }

        // Ignore the commands that were already on their way when either the game or the round ended for this player //
        if ( this.isOverForPlayer( playerId ) ) return;
        if ( message.roundNumber !== undefined && message.roundNumber !== this.game.roundCounter ) return;

        this.pendingCommands[ playerId ] = Array.isArray( message.commands ) ? message.commands : [];
        if ( this.waitingTime === null ) this.waitingTime = Date.now();
        this.playRoundIfReady();
        if ( this.pendingCommands[ playerId ] ) this.#sendMessage( { type: "Waiting", roundNumber: this.game.roundCounter }, playerId );
    }

    getActivePlayerIds() { // Get the remote players that are still playing //
        return this.remotePlayerIds.filter( function( playerId ) { return !this.isOverForPlayer( playerId ); }, this );
    }

    getLatePlayerIds() { // Get the remote players that are keeping somebody else waiting //
        if ( this.waitingTime === null ) return [];
        return this.getActivePlayerIds().filter( function( playerId ) { return !this.pendingCommands[ playerId ]; }, this );
    }

    remindLatePlayers( maxWait ) { // Tell the late players that somebody is waiting for them, and for how many minutes at most. Null means forever //
        this.isReminderSent = true;
        this.getLatePlayerIds().forEach( function( playerId ) {
            this.#sendMessage( { type: "Reminder", roundNumber: this.game.roundCounter, maxWait: maxWait }, playerId );
        }, this );
    }

    playRoundIfReady() { // Play the next round, if there is no other remote player to wait for //
        let controller = this;
        let activePlayerIds = this.getActivePlayerIds();
        let areAllReady = activePlayerIds.every( function( playerId ) { return controller.pendingCommands[ playerId ]; } );
        if ( !areAllReady ) return;

        // Play the round //
        for ( let playerId in this.pendingCommands ) {
            this.applyCommands( playerId, this.game.players[ playerId ], this.pendingCommands[ playerId ] );
        }
        this.forgetCommands();
        this.playNextRound();
        if ( this.isOver() ) this.closeRecording();

        // Tell the players what has happened //
        activePlayerIds.forEach( function( playerId ) {
            controller.#sendMessage( controller.buildRoundResult( playerId, true ), playerId );
            if ( controller.isOverForPlayer( playerId ) ) controller.sendGameOver( playerId );
        } );
    }

    isOver() { // Checks if there is nothing left to play for any remote player //
        return this.remotePlayerIds.every( this.isOverForPlayer, this );
    }

    isOverForPlayer( playerId ) { // Checks if the game is over, at least for this player //
        console.assert( playerId, "Null argument found on method", this, playerId );
        return this.game.status === Game.Status.Over || this.game.players[ playerId ].status !== Gamer.Status.Playing;
    }

    playNextRound() { // Advance the game by one round, calculate its events, and record it //
        this.recordHeader();
        let previousUnits = this.buildUnitRecords();
        this.game.playNextRound();
        let roundRecord = this.buildRoundRecord();
        this.roundEvents = GameEvent.getEventsOfRound( previousUnits, roundRecord.units, roundRecord.intents );
        if ( this.recorder ) this.recorder.write( JSON.stringify( roundRecord ) );
        this.applyBotCommands();
    }

    applyBotCommands() { // Ask each computer player for the commands of the next round //
        Object.keys( this.bots ).forEach( this.applyBotCommandsOf, this );
    }

    applyBotCommandsOf( playerId ) { // Ask a computer player for the commands of the next round //
        console.assert( playerId, "Null argument found on method", this, playerId );
        let commands = this.bots[ playerId ].getCommands( this.buildRoundResult( playerId, true ) );
        this.applyCommands( playerId, this.game.players[ playerId ], commands );
    }

    applyCommands( playerId, gamer, commands ) { // Convert commands to intents for a player. The wrong commands are ignored //
        console.assert( playerId && gamer && commands, "Null argument found on method", this, playerId, gamer, commands );
        let game = this.game;
        let map = game.map;
        function areValidCoords( x, y ) { /* anybody can connect to the server and send anything */
            let max = 4*map.length;
            return Number.isInteger( x ) && Number.isInteger( y ) && Math.abs( x ) <= max && Math.abs( y ) <= max;
        }
        commands.forEach( function( command ) {
            let unit = command && Object.hasOwn( game.units, command.unitId ) ? game.units[ command.unitId ] : null;
            if ( !unit || unit.currentPlayer.id !== playerId ) return;

            switch ( command.commandType ) {
                case "Move":
                    if ( areValidCoords( command.targetX, command.targetY ) ) {
                        let globalTarget = localToGlobal( command.targetX, command.targetY, gamer, map.length, map.shape );
                        unit.setTargetIntent( map.getCell( globalTarget[0], globalTarget[1] ) );
                    }
                    break;
                case "March":
                    if ( areValidCoords( command.directionX, command.directionY ) ) {
                        let localCoords = globalToLocal( unit.currentCell.x, unit.currentCell.y, gamer, map.length, map.shape );
                        let marchTarget = localToGlobal( localCoords[0] + command.directionX, localCoords[1] + command.directionY, gamer, map.length, map.shape );
                        game.addIntent( new Intent( unit, map.getCell( marchTarget[0], marchTarget[1] ), true ) );
                    }
                    break;
                default:
                    unit.setHoldIntent();
                    break;
            }
        } );
    }

    sendGameOver( playerId, hasResigned = false ) { // Tell a player how the game ended //
        console.assert( playerId, "Null argument found on method", this, playerId );
        let gamer = this.game.players[ playerId ];
        this.#sendMessage( {
            type: "GameOver",
            playerId: playerId,
            result: hasResigned ? "Resignation" : gamer.status === Gamer.Status.Victorious ? "Victory" : "Defeat",
            finalStats: {
                roundsPlayed: this.game.roundCounter,
                playerUnitCount: gamer.getTotalUnits(),
                totalUnitCount: this.game.getTotalUnits()
            }
        }, playerId );
    }

    setModule( gameModule ) { // Change the rules of this game, from the next round on //
        console.assert( gameModule, "Null argument found on method", this, gameModule );
        this.game.setModule( gameModule );
    }

    // RECORDING //

    recordHeader() { // Write the start of the game into the recording, if any. It happens at the first round only, when all the players have joined //
        if ( !this.recorder || this.#isHeaderWritten ) return;
        this.recorder.write( JSON.stringify( this.buildHeaderRecord() ) );
        this.#isHeaderWritten = true;
    }

    closeRecording() { // Complete the recording, if any //
        this.recordHeader();
        if ( this.recorder ) this.recorder.close();
        this.recorder = null;
    }

    buildHeaderRecord() { // Build the NDJSON header line (game config, players, initial units in global coords) //
        let game = this.game;
        this.#recordedModule = game.module;

        let players = [];
        for ( let playerId in game.players ) {
            let p = game.players[ playerId ];
            players.push({
                id: p.id,
                name: p.name,
                type: p.type,
                originX: p.originX,
                originY: p.originY,
                rotation: p.rotation,
                isMirrored: p.isMirrored
            });
        }

        // Holes. The replay viewer cannot calculate them, because the pattern "Kaleido" places them randomly //
        let holeCells = [];
        for ( let cellId in game.map.cells ) {
            let cell = game.map.cells[ cellId ];
            if ( cell.isHole ) {
                holeCells.push( [ cell.x, cell.y ] );
            }
        }

        return {
            type: "header",
            version: 2, // version 2 includes the deny reason of each intent, no colours, and the unit IDs are emoticons
            gameId: this.gameId,
            timestamp: new Date().toISOString(),
            module: game.module.getDescription(),
            config: {
                length: game.map.length,
                shape: game.map.shape,
                degreesOfFreedom: game.map.degreesOfFreedom,
                resourcePattern: game.resourcePattern,
                carvings: game.carvings,
                seed: this.seed,
                unknownHoles: this.unknownHoles,
                ...game.tuning,
                rules: game.module.fingerprint
            },
            players: players,
            units: this.buildUnitRecords(),
            ...this.buildPlayerPropertiesRecord(),
            holeCells: holeCells
        };
    }

    buildPlayerPropertiesRecord() { // Build the snapshot of what the players have in this module. In most of the modules they have nothing, so there is no field at all //
        if ( Object.keys( this.game.module.playerProperties ).length === 0 ) return {};
        return { playerProperties: Object.fromEntries( Object.values( this.game.players ).map( function( player ) { return [ player.id, { ...player.properties } ]; } ) ) };
    }

    buildUnitRecords() { // Build the snapshot of all the units, in global coords //
        let units = [];
        for ( let unitId in this.game.units ) {
            let u = this.game.units[ unitId ];
            let unitRecord = {
                id: u.id,
                x: u.currentCell.x,
                y: u.currentCell.y,
                playerId: u.currentPlayer.id
            };
            /* Most of the units have no property and the default sight, so only the others mention them */
            let properties = Object.entries( u.properties ).filter( function( [ name, value ] ) { return value !== null; } );
            if ( properties.length > 0 ) unitRecord.properties = Object.fromEntries( properties );
            if ( u.sight !== DEFAULT_SIGHT ) unitRecord.sight = u.sight;
            if ( u.sightDirections ) unitRecord.sightDirections = u.sightDirections;
            if ( u.revealedCells.length > 0 ) unitRecord.revealedCells = u.revealedCells.map( function( cell ) { return [ cell.x, cell.y ]; } );
            units.push( unitRecord );
        }
        return units;
    }

    buildRoundRecord() { // Build an NDJSON round line (complete unit snapshot + all intents with outcomes in global coords) //
        let game = this.game;

        let intents = [];
        for ( let unitId in game.units ) {
            /* A converted unit inherits the intent of its attacker, so that the recording shows who converted it */
            let attackerIntent = game.lastRound.conversions[ unitId ];
            let intent = attackerIntent || game.lastRound.intents[ unitId ];
            if ( !intent ) continue;

            let intentRecord = { unitId: unitId, ...this.buildIntentRecord( intent ) };
            if ( attackerIntent ) {
                /* The players do not know what a converted unit was trying to do. Only whoever studies the recording does */
                intentRecord.outcome = Intent.Outcome.Denied;
                intentRecord.ownIntent = this.buildIntentRecord( game.lastRound.intents[ unitId ] );
            }
            intents.push( intentRecord );
        }

        let record = {
            type: "round",
            n: game.roundCounter,
            units: this.buildUnitRecords(),
            ...this.buildPlayerPropertiesRecord(),
            intents: intents
        };

        // Take note of the new rules, if they have just changed //
        if ( this.#recordedModule && this.#recordedModule !== game.module ) {
            record.rules = game.module.fingerprint;
            this.#recordedModule = game.module;
        }
        return record;
    }

    buildIntentRecord( intent ) { // Build the description of an intent, in global coords //
        console.assert( intent, "Null argument found on method", this, intent );
        return {
            action: intent.action,
            fromX: intent.currentCell.x,
            fromY: intent.currentCell.y,
            toX: intent.step.nextCell.x,
            toY: intent.step.nextCell.y,
            direction: intent.step.direction,
            outcome: intent.outcome,
            denyReason: intent.denyReason
        };
    }

    // ROUND RESULT //

    buildRoundResult( playerId, includeEvents ) { // Build a RoundResult message for a specific player //
        console.assert( playerId, "Null argument found on method", this, playerId );
        let gamer = this.game.players[ playerId ];
        if ( !gamer ) return null;

        let cheats = this.getCheats( playerId );
        let showAllUnits = cheats[ Game.Cheat.NoFogOfWar ];
        let showIntents  = cheats[ Game.Cheat.ShowIntents ];
        let map = this.game.map;

        function toLocalCellId( cellId ) { // Translates the ID of a cell into local coordinates //
            let parts = cellId.split( "," );
            let gx = parseInt( parts[0] ), gy = parseInt( parts[1] );
            let local = globalToLocal( gx, gy, gamer, map.length, map.shape );
            return local.toString();
        }

        function toLocalDir( direction ) { // Translates a direction into the local one //
            if ( !direction ) return direction;
            return globalToLocalDirection( direction, gamer );
        }

        // Compute visibility //
        let playerVisibleCellsMap = gamer.getVisibleCellsMap();

        // Visible cells: IDs translated to local coordinates //
        let visibleCells = [];
        for ( let cellId in playerVisibleCellsMap ) {
            visibleCells.push( toLocalCellId( cellId ) );
        }

        // Visible holes: IDs translated to local coordinates //
        let visibleHoles = Object.keys( gamer.getVisibleHolesMap() ).map( toLocalCellId );

        // Visited cells: IDs translated to local coordinates //
        let visitedCells = [];
        for ( let cellId in map.cells ) {
            let cell = map.cells[ cellId ];
            if ( cell.visitingPlayers[ playerId ] && !cell.isHole ) {
                visitedCells.push( toLocalCellId( cellId ) );
            }
        }

        // Visible units: coordinates translated to local //
        let visibleUnits = [];
        let visibleUnitIds = {};
        for ( let unitId in this.game.units ) {
            let unit = this.game.units[ unitId ];
            let isVisible = showAllUnits || playerVisibleCellsMap[ unit.currentCell.id ];
            if ( isVisible ) {
                visibleUnitIds[ unitId ] = true;
                let isFriendly = unit.currentPlayer.id === playerId;
                let intentDirection = null;
                if ( unit.currentIntent && (isFriendly || showIntents) ) {
                    intentDirection = unit.currentIntent.step.direction;
                    if ( intentDirection === Step.Direction.North && unit.currentIntent.action === Intent.Action.Hold ) {
                        intentDirection = null;
                    }
                }
                let localCoords = globalToLocal( unit.currentCell.x, unit.currentCell.y, gamer, map.length, map.shape );
                /* What the other units can see is a secret of their players */
                let ownSight = isFriendly ? { sight: unit.sight, sightDirections: unit.sightDirections && unit.sightDirections.map( toLocalDir ), revealedCells: unit.revealedCells.map( function( cell ) { return toLocalCellId( cell.id ); } ) } : {};
                visibleUnits.push({
                    unitId: unit.id,
                    x: localCoords[0],
                    y: localCoords[1],
                    isFriendly: isFriendly,
                    faction: swapFactionForRecipient( unit.currentPlayer.faction, gamer.faction ),
                    properties: getLocalProperties( unit.properties, this.game.module.unitProperties, gamer ),
                    currentIntentDirection: toLocalDir( intentDirection ),
                    ...ownSight
                });
            }
        }

        // Events: coordinates translated to local //
        let events = [];
        if ( includeEvents ) {
            let knownEvents = GameEvent.getKnownEvents( this.roundEvents, playerId, visibleUnitIds );
            for ( let i = 0; i < knownEvents.length; ++i ) {
                let event = knownEvents[ i ];
                let localFrom = globalToLocal( event.fromX, event.fromY, gamer, map.length, map.shape );
                let localTo   = globalToLocal( event.toX, event.toY, gamer, map.length, map.shape );
                let previousPlayer = this.game.players[ event.previousPlayerId ];
                let newPlayer = previousPlayer ? this.game.units[ event.unitId ].currentPlayer : null;
                events.push({
                    eventType: event.eventType,
                    unitId: event.unitId,
                    fromX: localFrom[0],
                    fromY: localFrom[1],
                    toX: localTo[0],
                    toY: localTo[1],
                    direction: toLocalDir( event.direction ),
                    previousFaction: previousPlayer ? swapFactionForRecipient( previousPlayer.faction, gamer.faction ) : null,
                    newFaction: newPlayer ? swapFactionForRecipient( newPlayer.faction, gamer.faction ) : null,
                    attackerUnitId: event.attackerUnitId
                });
            }
        }

        let ordersLimit = this.game.module.getOrdersLimit( gamer );
        return {
            type: "RoundResult",
            roundNumber: this.game.roundCounter,
            visibleCells: visibleCells,
            visibleHoles: visibleHoles,
            visitedCells: visitedCells,
            visibleUnits: visibleUnits,
            events: events,
            playerStats: {
                playerUnitCount: gamer.getTotalUnits(),
                totalUnitCount: this.game.getTotalUnits(),
                playerStatus: gamer.status,
                ordersLimit: Number.isFinite( ordersLimit ) ? ordersLimit : null,
                properties: { ...gamer.properties }
            }
        };
    }
}

class Client { // Whoever is connected to the server //
    // INSTANCE PROPERTIES //
    connection;  // the conversation with this client
    game = null; // the HostedGame that this client is playing, if any
    seat = null; // the Seat that this client is taking in that game

    // CONSTRUCTOR //
    constructor( connection ) {
        console.assert( connection, "Null argument found on constructor", connection );
        this.connection = connection;
    }
}

class Seat { // The place of one remote player in one game //
    // INSTANCE PROPERTIES //
    playerId;        // ID of the player
    playerType;      // type of the player, either Human or External
    defaultName;     // name for a player that does not choose any
    key;             // secret that proves who owns this seat. The client uses it to come back
    client = null;   // the Client that is playing, or null if nobody is connected
    isTaken = false; // true if this seat has an owner, even when it is not connected

    // CONSTRUCTOR //
    constructor( playerId, playerType, defaultName ) {
        console.assert( playerId && playerType && defaultName, "Null argument found on constructor", playerId, playerType, defaultName );
        this.playerId = playerId;
        this.playerType = playerType;
        this.defaultName = defaultName;
        this.release();
    }

    // METHODS //
    release() { // Makes this seat available to anybody. The previous owner cannot come back //
        this.key = generateUUID();
        this.isTaken = false;
    }
}

class HostedGame { // One of the games of a server, together with its players //
    // INSTANCE PROPERTIES //
    controller;           // the ServerController of this game
    seats;                // list of Seat, one for each remote player. A seat disappears when a computer player replaces its owner
    isForOnePlayer;       // true if there is only one remote player since the start
    isCustom;             // true if a client has chosen the options of this game. In such case, the game lasts only as long as its players stay
    lastTime = Date.now(); // the last time when somebody was here

    // STATIC PROPERTIES //
    static State = Object.freeze({
        "Waiting": "waiting for players", /* somebody has either left or never arrived, so the game is paused */
        "Playing": "playing",
        "Over":    "over"
    });

    // CONSTRUCTOR //
    constructor( controller, isCustom ) {
        console.assert( controller, "Null argument found on constructor", controller );
        this.controller = controller;
        this.isCustom = isCustom;
        this.seats = controller.remotePlayerIds.map( function( playerId ) {
            let gamer = controller.game.players[ playerId ];
            return new Seat( playerId, gamer.type, gamer.name );
        } );
        this.isForOnePlayer = this.seats.length === 1;
    }

    // METHODS //
    getState() { // Gets the state of this game: a value of HostedGame.State //
        if ( this.controller.isOver() ) return HostedGame.State.Over;
        return this.seats.every( function( seat ) { return seat.client; } ) ? HostedGame.State.Playing : HostedGame.State.Waiting;
    }
    hasClients() { // Checks if at least one client is connected to this game //
        return this.seats.some( function( seat ) { return seat.client; } );
    }
    getSeat( playerId ) { // Gets the seat of a remote player, or throws an error if there is no such player //
        let seat = this.seats.find( function( seat ) { return seat.playerId === playerId; } );
        if ( !seat ) throw new Error( "There is no such player. The players of this game are: " + this.controller.remotePlayerIds.join( ", " ) );
        return seat;
    }
    getFreeSeat( playerType ) { // Gets a seat available to some type of player, if any //
        console.assert( playerType, "Null argument found on method", this, playerType );
        return this.seats.find( function( seat ) { return !seat.isTaken && seat.playerType === playerType; } );
    }
    getSeatFor( playerType, seatKey ) { // Gets the seat for a client that knows the ID of this game, if any //
        console.assert( playerType, "Null argument found on method", this, playerType );
        let ownSeat = this.seats.find( function( seat ) { return seat.key === seatKey; } );
        /* When a game has one seat only, its ID is enough to come back from anywhere */
        let onlySeat = this.isForOnePlayer ? this.seats.find( function( seat ) { return seat.playerType === playerType; } ) : null;
        return ownSeat || onlySeat || this.getFreeSeat( playerType );
    }
    isOpenTo( playerType ) { // Checks if this game is suitable for a client that does not ask for any specific game //
        console.assert( playerType, "Null argument found on method", this, playerType );
        /* Nobody likes to wait for somebody that has already left */
        return !this.isCustom && !!this.getFreeSeat( playerType ) && this.seats.every( function( seat ) { return !seat.isTaken || seat.client; } );
    }
}

class GameServer { // Hosts many games at the same time. The host decides the options, and all the players connect in the same way: people, trained AIs, and any other program //
    // INSTANCE PROPERTIES //
    games = {};      // map: gameId → HostedGame
    settings;        // the GameSettings of the next games
    #log;            // function that receives a short text about what has just happened
    #archive;        // where the recordings are: an object with the methods createRecorder( gameId, moduleName ), getRecordings(), and read( gameId, onRead )

    // STATIC PROPERTIES //
    static MAX_GAMES = 1000;     // a safety limit, since anybody can connect
    static REMINDER_TIME = 5000; // milliseconds before telling a player that the others are waiting

    // CONSTRUCTOR //
    constructor( settings, log, archive ) {
        console.assert( settings && log && archive, "Null argument found on constructor", settings, log, archive );
        this.settings = settings;
        this.#log = log;
        this.#archive = archive;
    }

    // FUNCTIONS //
    static getShortId( gameId ) { // Gets the first characters of an ID: they are easier to read, and enough to recognise a game //
        console.assert( gameId, "Null argument found on function", gameId );
        return gameId.slice( 0, 8 );
    }

    // METHODS //
    addConnection( connection ) { // Listens to a new client //
        console.assert( connection, "Null argument found on method", this, connection );
        let server = this;
        let client = new Client( connection );
        connection.onMessage = function( message ) {
            server.handleMessage( client, message );
        };
        connection.onClose = function() {
            server.removeFromGame( client );
        };
    }
    handleMessage( client, message ) { // Handles a message coming from a client //
        console.assert( client, "Null argument found on method", this, client );
        if ( message.type === "JoinGame" ) {
            this.joinGame( client, message );
        } else if ( message.type === "SubmitCommands" && client.game ) {
            /* The client cannot choose which player it is */
            client.game.controller.handleSubmitCommands( { ...message, playerId: client.seat.playerId } );
        } else if ( message.type === "Resign" && client.game ) {
            this.resign( client );
        } else if ( message.type === "GetRecording" ) {
            this.sendRecording( client, message.gameId );
        }
    }
    joinGame( client, message ) { // Gives a seat to a client, either in some specific game or in the most suitable one //
        console.assert( client && message, "Null argument found on method", this, client, message );
        this.removeFromGame( client );
        let playerType = Gamer.isRemoteType( message.playerType ) ? message.playerType : Gamer.Type.Human;
        let game, seat;
        try {
            if ( message.gameId ) {
                if ( !Object.hasOwn( this.games, message.gameId ) ) throw new Error( "The server does not know this game: it may have been erased" );
                game = this.games[ message.gameId ];
                seat = game.getSeatFor( playerType, message.seatKey );
                if ( !seat ) throw new Error( "There is no room for you in this game. If you were playing it, somebody else has taken your place" );
            } else if ( message.settings ) {
                if ( !this.settings.isOn( "customGames" ) ) throw new Error( "The options are up to the server: it does not allow custom games" );
                game = this.startGame( this.settings.getCopyWith( message.settings, false ), true );
            } else {
                game = Object.values( this.games ).find( function( game ) { return game.isOpenTo( playerType ); } );
                if ( !game && !this.settings.getList( "players" ).includes( playerType ) ) throw new Error( "The games of this server are not for " + playerType + " players" );
                if ( !game ) game = this.startGame( this.settings );
            }
            if ( !seat ) seat = game.getFreeSeat( playerType );
            if ( !seat ) throw new Error( "There is no seat for " + playerType + " players" );
        } catch ( e ) {
            client.connection.send( { type: "JoinRefused", reason: e.message } );
            return;
        }

        // Only one client at a time can take the seat //
        if ( seat.client ) {
            let previousClient = seat.client;
            this.removeFromGame( previousClient );
            previousClient.connection.close( "This game has been opened somewhere else" );
        }
        seat.client = client;
        seat.isTaken = true;
        client.game = game;
        client.seat = seat;
        let name = GameSettings.getValidName( message.name ) || seat.defaultName;
        game.controller.setPlayerName( seat.playerId, name );
        game.controller.isReminderSent = false; // whoever comes back may not know that the others are waiting
        this.#logGame( game, seat.playerId + " (" + name + ", " + seat.playerType + ") has joined" );
        game.controller.sendCurrentState( seat.playerId );
    }
    startGame( settings, isCustom = false ) { // Starts a new game, and returns it. Its players can join it later //
        let server = this;
        this.eraseOldGames();
        if ( Object.keys( this.games ).length >= GameServer.MAX_GAMES ) throw new Error( "The server is full" );

        let gameId = generateUUID();
        let game;
        let controller = new ServerController( function( message, playerId ) {
            let seat = game && game.seats.find( function( seat ) { return seat.playerId === playerId; } );
            if ( message.type === "GameInit" ) message.seatKey = seat ? seat.key : null;
            if ( seat && seat.client ) seat.client.connection.send( message );
        }, settings.isOn( "record" ) ? this.#archive.createRecorder( gameId, settings.get( "module" ) ) : null );
        controller.startGame( { ...settings.getGameConfig(), gameId: gameId } );
        game = new HostedGame( controller, isCustom );
        this.games[ gameId ] = game;
        this.#logGame( game, "started with seed " + controller.seed );
        return game;
    }
    updateModules() { // Changes the rules of all the games, including those in progress, after some modules have been defined again. If any of them is not valid, it throws an error and nothing changes //
        GameModule.update();
        this.settings = this.settings.getCopyWith( {} );
        let changedNames = new Set();
        for ( let gameId in this.games ) {
            let controller = this.games[ gameId ].controller;
            let gameModule = GameModule.get( controller.game.module.name );
            if ( gameModule === controller.game.module ) continue;
            controller.setModule( gameModule );
            changedNames.add( gameModule.name );
        }
        changedNames.forEach( function( name ) { this.#log( "The games of the module " + name + " follow its new rules " + GameModule.get( name ).fingerprint + " from the next round on" ); }, this );
    }
    removeFromGame( client ) { // Takes note that a client has left its game, if any. Its seat is still reserved //
        console.assert( client, "Null argument found on method", this, client );
        let game = client.game;
        let seat = client.seat;
        if ( !game ) return;
        client.game = null;
        client.seat = null;
        seat.client = null;
        game.lastTime = Date.now();
        this.#logGame( game, seat.playerId + " has left" );
        game.controller.withdrawCommands( seat.playerId );
        if ( game.isCustom && !game.hasClients() ) this.endGame( game.controller.gameId );
    }
    kick( gameId, playerId ) { // Frees a seat, so that somebody else can take it. The game waits for the new player //
        let game = this.games[ gameId ];
        let seat = game.getSeat( playerId );
        let client = seat.client;
        if ( client ) {
            this.removeFromGame( client );
            client.connection.close( "The server has given your seat to somebody else" );
        }
        seat.release();
        game.controller.setPlayerName( playerId, seat.defaultName );
        this.#logGame( game, playerId + " has been kicked" );
    }
    replacePlayer( gameId, playerId, reason ) { // Lets a computer player take the place of a player, so that the others can go on //
        let game = this.games[ gameId ];
        let client = game.getSeat( playerId ).client;
        if ( game.controller.isOverForPlayer( playerId ) ) throw new Error( "The game is already over for this player" );
        this.#removeSeat( game, playerId );
        if ( client ) client.connection.close( reason );
    }
    resign( client ) { // Lets a player give up. The others go on against a computer player //
        console.assert( client, "Null argument found on method", this, client );
        let game = client.game;
        let playerId = client.seat.playerId;
        if ( game.controller.isOverForPlayer( playerId ) ) return;
        game.controller.sendGameOver( playerId, true );
        this.#logGame( game, playerId + " has resigned" );
        this.#removeSeat( game, playerId );
    }
    #removeSeat( game, playerId ) { // Gives the units of a player to a computer player, until the end of the game //
        console.assert( game && playerId, "Null argument found on method", this, game, playerId );
        let seat = game.getSeat( playerId );
        if ( seat.client ) {
            seat.client.game = null;
            seat.client.seat = null;
        }
        game.seats = game.seats.filter( function( otherSeat ) { return otherSeat !== seat; } );
        let botType = this.settings.get( "substitute" );
        this.#logGame( game, playerId + " is now a computer player (" + botType + ")" );
        game.controller.replacePlayer( playerId, botType );
        if ( game.isCustom && !game.hasClients() ) this.endGame( game.controller.gameId );
    }
    checkLatePlayers() { // Takes care of the players that are keeping the others waiting: at first they are reminded, then they are replaced. It must be called regularly //
        let maxWait = this.settings.getNumber( "maxWait" );
        for ( let gameId in this.games ) {
            let controller = this.games[ gameId ].controller;
            if ( controller.waitingTime === null ) continue;
            let time = Date.now() - controller.waitingTime;
            if ( maxWait !== null && time >= maxWait*60*1000 ) {
                controller.getLatePlayerIds().forEach( function( playerId ) {
                    this.replacePlayer( gameId, playerId, "You kept the others waiting for too long: a computer player has taken your place" );
                }, this );
            } else if ( time >= GameServer.REMINDER_TIME && !controller.isReminderSent ) {
                controller.remindLatePlayers( maxWait );
            }
        }
    }
    endGame( gameId ) { // Ends a game and releases its memory //
        let game = this.games[ gameId ];
        delete this.games[ gameId ];
        this.#disconnectAll( game, "The server has ended this game" );
        game.controller.closeRecording();
        this.#logGame( game, "erased" );
    }
    eraseOldGames() { // Erases the games that nobody has been playing for too long //
        let server = this;
        let oldestTime = Date.now() - this.settings.getNumber( "keepHours" )*60*60*1000;
        Object.keys( this.games ).forEach( function( gameId ) {
            let game = server.games[ gameId ];
            if ( !game.hasClients() && game.lastTime < oldestTime ) server.endGame( gameId );
        } );
    }
    getRecordings() { // Gets the list of the complete recordings, from the most recent: { gameId, time } //
        return this.#archive.getRecordings().filter( function( recording ) { return !this.isBeingRecorded( recording.gameId ); }, this );
    }
    isBeingRecorded( gameId ) { // Checks if the recording of a game is not complete yet //
        return Object.hasOwn( this.games, gameId ) && !!this.games[ gameId ].controller.recorder;
    }
    sendRecording( client, gameId ) { // Sends a recording to whoever knows the ID of its game //
        console.assert( client, "Null argument found on method", this, client );
        /* A recording shows everything, so nobody can have it while somebody is still playing */
        if ( this.isBeingRecorded( gameId ) ) {
            client.connection.send( { type: "RecordingRefused", reason: "Somebody is still playing this game. Its recording will be available at the end" } );
            return;
        }
        this.#archive.read( gameId, function( text ) {
            client.connection.send( text ? { type: "Recording", gameId: gameId, text: text } : { type: "RecordingRefused", reason: "The server does not have the recording of this game" } );
        } );
    }
    hasGamesInProgress() { // Checks if closing this server would erase some game that is not over //
        return Object.values( this.games ).some( function( game ) { return !game.controller.isOver(); } );
    }
    close() { // Ends all the games //
        for ( let gameId in this.games ) {
            this.#disconnectAll( this.games[ gameId ], "The server has been closed, and its games are gone" );
        }
        this.games = {};
    }
    #disconnectAll( game, reason ) { // Closes the conversation with all the players of a game //
        console.assert( game && reason, "Null argument found on method", this, game, reason );
        game.seats.forEach( function( seat ) {
            if ( !seat.client ) return;
            seat.client.game = null;
            seat.client.seat = null;
            seat.client.connection.close( reason );
            seat.client = null;
        } );
    }
    #logGame( game, text ) { // Logs something about a game //
        console.assert( game && text, "Null argument found on method", this, game, text );
        this.#log( "Game " + GameServer.getShortId( game.controller.gameId ) + ": " + text );
    }
}
