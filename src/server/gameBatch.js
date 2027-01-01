"use strict";

// Many games played at the same time by one training program, which controls all their External players.
// This file must be loaded after serverSideController.js. It exchanges numbers rather than messages, because a training needs millions of rounds:
// the observations are calculated here, next to the engine, and the program only answers with one action for each unit.

// CLASSES //

class BatchPlayer { // An External player of one of the games. It knows how to look at the map from its own point of view //
    // INSTANCE PROPERTIES //
    gamer;            // the Gamer of the engine
    index;            // position of this player among the External players of its game
    knowsAllHoles;    // false if the holes are unknown until the player sees them
    #headings;        // list: heading in local coordinates → index of the cell among the adjacent ones
    #offsetIndexes;   // list: index of an observed cell in local coordinates → its index in global coordinates
    #directionIndexes = {}; // map: direction of a step in global coordinates → its position in the observation
    #sights = {};     // map: number of steps and directions → map: cellId → what can be observed from there: { cells, areVisible }

    // CONSTRUCTOR //
    constructor( gamer, index, knowsAllHoles ) {
        console.assert( gamer && Number.isInteger(index), "Invalid argument found on constructor", gamer, index );
        this.gamer = gamer;
        this.index = index;
        this.knowsAllHoles = knowsAllHoles;

        // Translate the point of view once for all //
        let globalOffsets = Bot.observedOffsets.map( String );
        this.#offsetIndexes = Bot.observedOffsets.map( function( offset ) {
            let mirrored = gamer.isMirrored ? mirrorCoords( offset[0], offset[1] ) : offset;
            return globalOffsets.indexOf( Compass.rotateByMultipleSextants( mirrored[0], mirrored[1], gamer.rotation ).toString() );
        } );
        this.#headings = this.#offsetIndexes.slice( 0, 6 );
        orderedDirValues.forEach( function( direction ) {
            this.#directionIndexes[ direction ] = 1 + orderedDirValues.indexOf( globalToLocalDirection( direction, gamer ) );
        }, this );
    }

    // FUNCTIONS //
    static getIntent( round, unitId ) { // Gets what a unit did during a round. A converted unit follows its attacker //
        console.assert( round && unitId, "Null argument found on function", round, unitId );
        return round.conversions[ unitId ] || round.intents[ unitId ];
    }

    // METHODS //
    isPlaying() { // Checks if this player still has something to do //
        return this.gamer.status === Gamer.Status.Playing;
    }
    getAdjacentCell( unit, heading ) { // Gets the cell next to a unit, given a heading in local coordinates //
        console.assert( unit && Number.isInteger(heading), "Invalid argument found on method", this, unit, heading );
        return unit.currentCell.getAdjacentCells()[ this.#headings[ heading ] ];
    }
    getFriendlyTargets( round ) { // Gets the set of the cells targeted by the units of this player during a round //
        console.assert( round, "Null argument found on method", this, round );
        let targets = new Set();
        for ( let unitId in this.gamer.units ) {
            let intent = BatchPlayer.getIntent( round, unitId );
            if ( intent ) targets.add( intent.step.nextCell );
        }
        return targets;
    }
    observe( unit, round, friendlyTargets, observations, start ) { // Writes what a unit knows into a list of numbers, all equal to zero, from a given position on //
        console.assert( unit && round && friendlyTargets && observations && Number.isInteger(start), "Null argument found on method", this, unit, round, friendlyTargets, observations, start );
        /* REMARK: the result must always be the same as Bot.getObservation(), which starts from the messages of the server. See tests.js */
        let key = unit.sightDirections ? unit.sight + " " + unit.sightDirections : unit.sight;
        let sight = this.#sights[ key ]?.[ unit.currentCell.id ] || this.#lookFrom( unit, key );
        if ( unit.revealedCells.length > 0 ) sight = { cells: sight.cells, areVisible: sight.cells.map( function( cell, index ) { return sight.areVisible[ index ] || unit.revealedCells.includes( cell ); } ) };
        let playerId = this.gamer.id;

        // Find the cells targeted by the enemies that this unit can see //
        let enemyTargets = [];
        sight.cells.forEach( function( cell, index ) {
            let enemy = sight.areVisible[ index ] && cell.currentUnit;
            if ( enemy && enemy.currentPlayer !== this.gamer ) {
                let intent = BatchPlayer.getIntent( round, enemy.id );
                if ( intent ) enemyTargets.push( intent.step.nextCell );
            }
        }, this );

        // Describe each cell with seven numbers: empty, friendly unit, enemy unit, hole, fog, targeted by a friendly unit, targeted by an enemy //
        sight.cells.forEach( function( cell, index ) {
            let position = start + 7*index;
            if ( cell.isHole && ( this.knowsAllHoles || cell.visitingPlayers[ playerId ] ) ) {
                observations[ position + 3 ] = 1;
            } else if ( !sight.areVisible[ index ] ) {
                observations[ position + 4 ] = 1;
            } else {
                observations[ position + ( !cell.currentUnit ? 0 : cell.currentUnit.currentPlayer === this.gamer ? 1 : 2 ) ] = 1;
                if ( friendlyTargets.has( cell ) ) observations[ position + 5 ] = 1;
                if ( enemyTargets.includes( cell ) ) observations[ position + 6 ] = 1;
            }
        }, this );

        // Describe the last step of this unit with seven more numbers: either it held, or its heading //
        let lastIntent = BatchPlayer.getIntent( round, unit.id );
        observations[ start + 7*sight.cells.length + ( lastIntent && this.#directionIndexes[ lastIntent.step.direction ] || 0 ) ] = 1;

        // Describe the properties of the units in sight, if the module has any, with one more number for each value and for each cell //
        let position = start + GameBatch.OBSERVATION_SIZE;
        let unitProperties = unit.parentGame.module.unitProperties;
        for ( let name in unitProperties ) {
            let { values, isDirection } = unitProperties[ name ];
            sight.cells.forEach( function( cell, index ) {
                let value = sight.areVisible[ index ] ? cell.currentUnit?.properties[ name ] ?? null : null;
                if ( value !== null ) observations[ position + values.length*index + ( isDirection ? this.#directionIndexes[ value ] - 1 : values.indexOf( value ) ) ] = 1;
            }, this );
            position += values.length*sight.cells.length;
        }

        // Describe the properties of the player, if the module has any //
        observations.set( getLevelsOfProperties( this.gamer.properties, unit.parentGame.module.playerProperties, this.gamer.getTotalUnits() ), position );
    }
    #lookFrom( unit, key ) { // Finds what a unit can observe from its cell, and remembers it with a key: first the cell itself, then each ring in clockwise order //
        /* What is more than two steps away has no place in the observation */
        let cell = unit.currentCell;
        let visibleCells = new Set( cell.getVisibleCells( unit.sight, unit.sightDirections ) );
        let nearCells = [ ...cell.getAdjacentCells(), ...cell.getCellsWithDistance( 2 ) ];
        let cells = [ cell, ...this.#offsetIndexes.map( function( index ) { return nearCells[ index ]; } ) ];
        return ( this.#sights[ key ] ||= {} )[ cell.id ] = { cells: cells, areVisible: cells.map( function( cell ) { return visibleCells.has( cell ); } ) };
    }
}

class GameBatch { // Plays many games at the same time. As soon as one of them ends, another one takes its place //
    // INSTANCE PROPERTIES //
    gamesNumber;   // number of games at the same time
    playersNumber; // number of External players in each game
    maxRounds;     // number of rounds after which a game is stopped
    observationSize; // numbers that describe what a unit knows: they are more if the units or the players have some properties
    rewardName;    // name of the reward: see GameModule.rewards
    positions;     // list of the positions where the games start from. If it is empty, each game starts as usual
    #settings;     // the GameSettings of all the games
    #archive;      // where to record the games, if the settings ask for it
    #nextSeed;     // seed of the next game
    #games;        // list of { controller, players, unitIndexes, review, roundsNumber, needsMessages }
    #actors;       // list of the units that are waiting for an action: { player, unit }
    #rewards;      // Float32Array: for each unit that has acted in the last round, how much it has earned
    #outcomes;     // Uint8Array: for each game, a value of GameBatch.Outcome
    #results;      // Uint8Array: for each player of each game, a value of GameBatch.Result
    #unitCounts;   // Uint16Array: for each player of each game, the number of its units at the end of the last round

    // STATIC PROPERTIES //
    static OBSERVATION_SIZE = 140; // numbers that describe what a unit knows, without the properties of the units and of the players
    static ACTIONS_NUMBER = 7;     // the first action is to hold, the others are the six headings in clockwise order
    static Outcome = Object.freeze({
        "Playing": 0, /* the game goes on */
        "Over":    1, /* the game was over, so another one has started */
        "Stopped": 2  /* the game was too long, so another one has started */
    });
    static Result = Object.freeze({
        "Playing": 0,
        "Victory": 1,
        "Defeat":  2
    });

    // CONSTRUCTOR //
    constructor( settings, gamesNumber, maxRounds, archive, positions = [], rewardName = "" ) {
        console.assert( settings && gamesNumber > 0 && maxRounds > 0 && archive, "Invalid argument found on constructor", settings, gamesNumber, maxRounds, archive );
        this.#settings = settings;
        this.gamesNumber = gamesNumber;
        this.playersNumber = settings.getList( "players" ).filter( function( type ) { return type === Gamer.Type.External; } ).length;
        this.maxRounds = maxRounds;
        this.observationSize = Object.values( settings.module.unitProperties ).reduce( function( size, property ) {
            return size + property.values.length*( Bot.observedOffsets.length + 1 );
        }, GameBatch.OBSERVATION_SIZE ) + Object.values( settings.module.playerProperties ).reduce( function( size, property ) { return size + property.levels.length; }, 0 );
        this.#archive = archive;
        this.positions = positions;
        if ( this.playersNumber === 0 || settings.getList( "players" ).includes( Gamer.Type.Human ) ) throw new Error( "In a training, the players are either External or computer players" );

        // Choose the reward //
        let { name, rewards, defaultReward } = settings.module;
        this.rewardName = rewardName || defaultReward;
        if ( !this.rewardName ) throw new Error( "The module " + name + " has no reward, so it cannot be used in a training" );
        if ( !Object.hasOwn( rewards, this.rewardName ) ) throw new Error( "There is no reward called \"" + this.rewardName + "\". Choose from: " + Object.keys( rewards ).join( ", " ) );

        // Check all the positions straightaway, rather than in the middle of a training //
        positions.forEach( function( position, index ) {
            try {
                this.#startGame( index );
            } catch ( e ) {
                throw new Error( "The position number " + ( index + 1 ) + " is not possible. " + e.message );
            }
        }, this );

        // Start all the games //
        this.#nextSeed = settings.getGameConfig().seed;
        this.#games = [];
        while ( this.#games.length < gamesNumber ) this.#games.push( this.#startGame( this.#nextSeed++ ) );
        this.#outcomes = new Uint8Array( gamesNumber );
        this.#results = new Uint8Array( gamesNumber*this.playersNumber );
        this.#unitCounts = new Uint16Array( gamesNumber*this.playersNumber );
        this.#games.forEach( this.#countUnits, this );
        this.#findActors();
        this.#rewards = new Float32Array( 0 );
    }

    // FUNCTIONS //
    static readPositions( text ) { // Gets the list of all the positions written in a file. Each line has the same format as the first line of a recording, so a recording is valid too: its rounds are ignored //
        console.assert( typeof text === "string", "Invalid argument found on function", text );
        let positions = text.split( "\n" ).filter( function( line ) { return line.trim() !== ""; } ).map( function( line ) { return JSON.parse( line ); } );
        positions = positions.filter( function( position ) { return position.type === "header"; } );
        if ( positions.length === 0 ) throw new Error( "There are no positions in the file" );
        return positions;
    }

    // METHODS //
    #startGame( seed ) { // Starts one more game. The same seed always gives the same game //
        console.assert( Number.isInteger(seed), "Invalid argument found on method", this, seed );
        let gameId = generateUUID();
        let controller = new ServerController( function() {}, this.#settings.isOn( "record" ) ? this.#archive.createRecorder( gameId, this.#settings.get( "module" ) ) : null );
        let position = this.positions.length > 0 ? this.positions[ seed % this.positions.length ] : null;
        controller.startGame( { ...this.#settings.getGameConfig(), gameId: gameId, seed: seed, position: position } );
        let unitIndexes = {};
        Object.keys( controller.game.units ).forEach( function( unitId, index ) { unitIndexes[ unitId ] = index; } );
        return {
            controller: controller,
            players: controller.remotePlayerIds.map( function( playerId, index ) {
                return new BatchPlayer( controller.game.players[ playerId ], index, controller.areAllHolesKnown( playerId ) );
            } ),
            unitIndexes: unitIndexes,
            review: new RoundReview( controller.game ),
            roundsNumber: 0,
            needsMessages: !!controller.recorder || Object.keys( controller.bots ).length > 0
        };
    }
    #countUnits( game, gameIndex ) { // Takes note of how each player of a game is doing //
        game.players.forEach( function( player ) {
            let index = gameIndex*this.playersNumber + player.index;
            this.#unitCounts[ index ] = player.gamer.getTotalUnits();
            this.#results[ index ] = player.isPlaying() ? GameBatch.Result.Playing : player.gamer.status === Gamer.Status.Victorious ? GameBatch.Result.Victory : GameBatch.Result.Defeat;
        }, this );
    }
    #findActors() { // Finds all the units that are waiting for an action, sorted by game and by player //
        this.#actors = [];
        for ( let game of this.#games ) {
            for ( let player of game.players ) {
                if ( !player.isPlaying() ) continue;
                for ( let unitId in player.gamer.units ) {
                    this.#actors.push( { game: game, player: player, unit: player.gamer.units[ unitId ] } );
                }
            }
        }
    }
    play( actions ) { // Plays one round of each game. The argument contains one action for each unit, in the same order as in getState() //
        console.assert( actions, "Null argument found on method", this, actions );
        if ( actions.length !== this.#actors.length ) throw new Error( "There must be one action for each unit" );
        this.#actors.forEach( function( actor, index ) {
            let action = actions[ index ];
            if ( !( action < GameBatch.ACTIONS_NUMBER ) ) throw new Error( "There is no action " + action );
            let cell = action > 0 ? actor.player.getAdjacentCell( actor.unit, action - 1 ) : null;
            if ( cell && !cell.isHole ) actor.unit.setTargetIntent( cell );
        } );

        this.#games.forEach( function( game, gameIndex ) {
            game.review.start();

            // The messages are useful only to the computer players and to the recordings //
            if ( game.needsMessages ) {
                game.controller.playNextRound();
            } else {
                game.controller.game.playNextRound();
            }
            game.review.complete();
            ++game.roundsNumber;
            this.#countUnits( game, gameIndex );

            // Replace the games that have ended //
            let isOver = game.controller.isOver();
            this.#outcomes[ gameIndex ] = isOver ? GameBatch.Outcome.Over : game.roundsNumber >= this.maxRounds ? GameBatch.Outcome.Stopped : GameBatch.Outcome.Playing;
            if ( this.#outcomes[ gameIndex ] !== GameBatch.Outcome.Playing ) {
                game.controller.closeRecording();
                this.#games[ gameIndex ] = this.#startGame( this.#nextSeed++ );
            }
        }, this );

        // Judge what each unit has done. Its game may have just been replaced, but its review is still there //
        let gameModule = this.#settings.module;
        this.#rewards = Float32Array.from( this.#actors, function( { game, unit } ) { return gameModule.getReward( this.rewardName, unit, game.review ); }, this );
        this.#findActors();
    }
    getState() { // Gets the outcome of the last round, and what each unit knows before the next one //
        let state = {
            outcomes: this.#outcomes,     // for each game
            results: this.#results,       // for each player of each game
            unitCounts: this.#unitCounts, // for each player of each game
            rewards: this.#rewards,       // for each unit of the previous state
            gameIndexes: new Uint16Array( this.#actors.length ),   // for each unit
            playerIndexes: new Uint8Array( this.#actors.length ),  // for each unit
            unitIndexes: new Uint16Array( this.#actors.length ),   // for each unit. It never changes during a game
            observations: new Uint8Array( this.#actors.length*this.observationSize )
        };
        let index = 0;
        this.#games.forEach( function( game, gameIndex ) {
            let round = game.controller.game.lastRound;
            game.players.forEach( function( player ) {
                if ( !player.isPlaying() ) return;
                let friendlyTargets = player.getFriendlyTargets( round );
                for ( let unitId in player.gamer.units ) {
                    state.gameIndexes[ index ] = gameIndex;
                    state.playerIndexes[ index ] = player.index;
                    state.unitIndexes[ index ] = game.unitIndexes[ unitId ];
                    player.observe( player.gamer.units[ unitId ], round, friendlyTargets, state.observations, index*this.observationSize );
                    ++index;
                }
            }, this );
        }, this );
        return state;
    }
    getDescription() { // Gets what a training program must know before the first round //
        return {
            gamesNumber: this.gamesNumber,
            playersNumber: this.playersNumber,
            observationSize: this.observationSize,
            actionsNumber: GameBatch.ACTIONS_NUMBER,
            maxRounds: this.maxRounds,
            reward: this.rewardName,
            ...this.#settings.getGameConfig().tuning,
            module: this.#settings.module.getDescription(),
            rules: this.#settings.module.fingerprint
        };
    }
}
