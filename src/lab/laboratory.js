"use strict";

// The quick way to see what some rules cause, without training anybody: checks of fairness, scripted teams on maps designed for one tactic each, and some whole games.
// This file must be loaded after teams.js and serverSideController.js. The program is lab.js.

// CLASSES //

class DesignedMap { // A small map with a purpose, read from a drawing. The drawings are in the folders maps of the modules, and their format is described in RULES_GUIDE.md //
    // INSTANCE PROPERTIES //
    name;      // name of its file
    question;  // what this map is for
    plans;     // map: letter of the team, either A or B → list of its plans. Each one is a key of teamPlans, or a type of computer player
    maxRounds; // number of rounds after which a game is stopped
    position;  // where the holes and the units are, in the same format as the first line of a recording

    // STATIC PROPERTIES //
    static Symbol = Object.freeze({
        "Empty":   ".", /* an empty cell */
        "Hole":    "#", /* a hole */
        "TeamA":   "A", /* a unit of the first team */
        "TeamB":   "B", /* a unit of the second team */
        "Neutral": "n"  /* a neutral unit */
    });

    // CONSTRUCTOR //
    constructor( name, text ) { // If the drawing is not valid, it throws an error //
        console.assert( name && typeof text === "string", "Invalid argument found on constructor", name, text );
        function check( isValid, message ) { if ( !isValid ) throw new Error( "The map " + name + " is not valid. " + message ); }

        // Divide the description from the drawing //
        let lines = text.split( /\r?\n/ ).filter( function( line ) { return line.trim() !== ""; } );
        let fields = {}, rows = [];
        lines.forEach( function( line ) {
            let field = line.match( /^\s*([\w ]+?)\s*:\s*(.+?)\s*$/ );
            if ( field ) fields[ field[ 1 ] ] = field[ 2 ]; else rows.push( line.trim().split( /\s+/ ) );
        } );
        [ "question", "plans of A", "plans of B", "rounds" ].forEach( function( key ) { check( fields[ key ], "There is no \"" + key + "\"" ); } );
        this.name = name;
        this.question = fields[ "question" ];
        this.maxRounds = Number( fields[ "rounds" ] );
        check( Number.isInteger( this.maxRounds ) && this.maxRounds > 0, "The rounds must be a number" );
        this.plans = {};
        [ "A", "B" ].forEach( function( letter ) {
            this.plans[ letter ] = fields[ "plans of " + letter ].split( /\s*,\s*/ );
            this.plans[ letter ].forEach( function( plan ) { check( teamPlans[ plan ] || Bot.Type[ plan ], "There is no plan called " + plan ); } );
        }, this );

        // Read the drawing, from the top. Each row starts half a cell away from the others, as on the board //
        let length = ( rows.length + 1 )/2;
        check( Number.isInteger( length ) && length > 2, "The rows must be an odd number, at least 5" );
        this.position = { type: "header", config: { length: length, shape: Map.Shape.Hexagon, degreesOfFreedom: Map.DegreesOfFreedom.Six }, holeCells: [], units: [] };
        let playerIds = { [ DesignedMap.Symbol.TeamA ]: "p1", [ DesignedMap.Symbol.TeamB ]: "p2", [ DesignedMap.Symbol.Neutral ]: "p3" };
        rows.forEach( function( row, index ) {
            let y = length - 1 - index;
            check( row.length === 2*length - 1 - Math.abs( y ), "The row number " + ( index + 1 ) + " must have " + ( 2*length - 1 - Math.abs( y ) ) + " cells" );
            row.forEach( function( symbol, position ) {
                check( Object.values( DesignedMap.Symbol ).includes( symbol ), "There is no symbol " + symbol );
                let x = position - length + 1 + Math.max( 0, -y );
                if ( symbol === DesignedMap.Symbol.Hole ) this.position.holeCells.push( [ x, y ] );
                if ( playerIds[ symbol ] ) this.position.units.push( { x: x, y: y, playerId: playerIds[ symbol ] } );
            }, this );
        }, this );
        [ "p1", "p2" ].forEach( function( playerId ) {
            check( this.position.units.some( function( unit ) { return unit.playerId === playerId; } ), "Each team needs a unit" );
        }, this );
    }
}

class TacticFinder { // Finds the tactics that occur during a game, from what is written in its recording //
    // INSTANCE PROPERTIES //
    map;              // the Map, with its holes
    #neutralPlayerId; // ID of the neutral player
    #module;          // the GameModule of the game. It may add its own tactics
    #tuning;          // the options of its rules

    // STATIC PROPERTIES //
    static Tactic = Object.freeze({ /* the same for all the modules */
        "Pincer":     "Pincer",     /* a unit was captured while it was stepping away, because a friend of its attacker was closing its way out */
        "Pin":        "Pin",        /* a unit was captured although a friend was defending it, because the defender was attacked too */
        "Breach":     "Breach",     /* a unit was captured although a friend was defending it, and nobody was attacking the defender */
        "Defence":    "Defence",    /* a unit was attacked, but a friend defended it */
        "Chokepoint": "Chokepoint"  /* same as a defence, in a cell where the holes leave only separate ways: whoever wants to pass must capture it */
    });

    // CONSTRUCTOR //
    constructor( header, gameModule ) { // The first argument is the first line of a recording //
        console.assert( header && gameModule, "Null argument found on constructor", header, gameModule );
        let map = this.map = new Map( header.config.length, header.config.shape, header.config.degreesOfFreedom );
        for ( let cellId in map.cells ) map.cells[ cellId ].isHole = false;
        header.holeCells.forEach( function( coords ) { map.getCell( coords[ 0 ], coords[ 1 ] ).isHole = true; } );
        this.#module = gameModule;
        this.#tuning = { ...gameModule.getTuning(), ...header.config }; /* the older recordings do not mention all the options */
        this.#neutralPlayerId = header.players[ header.players.length - 1 ].id;
    }

    // FUNCTIONS //
    static isChokepoint( cell ) { // Checks if the holes around a cell divide its free neighbours into separate groups //
        console.assert( cell, "Null argument found on function", cell );
        return cell.getAdjacentCells().filter( function( adjacentCell, index, cells ) { return adjacentCell.isHole && !cells[ ( index + 1 ) % cells.length ].isHole; } ).length > 1;
    }

    // METHODS //
    #getUnit( unitRecord ) { // Gets a unit from its record, as the functions of the modules expect it //
        console.assert( unitRecord, "Null argument found on method", this, unitRecord );
        return { currentCell: this.map.getCell( unitRecord.x, unitRecord.y ), properties: unitRecord.properties || {} };
    }
    find( previousUnits, roundRecord ) { // Gets { captures, tactics } of a round. The arguments are the units before the round, and the line of the recording //
        console.assert( previousUnits && roundRecord, "Null argument found on method", this, previousUnits, roundRecord );
        /* What a unit wanted to do matters more than the reason why it could not, so that this works with any rules */
        let finder = this;
        let previousIdToUnit = {}, newOwners = {};
        previousUnits.forEach( function( unit ) { previousIdToUnit[ unit.id ] = unit; } );
        roundRecord.units.forEach( function( unit ) { newOwners[ unit.id ] = unit.playerId; } );
        let intents = roundRecord.intents.map( function( intent ) {
            /* The older recordings do not know what the captured units wanted to do. In such a case their target is unknown */
            let unit = previousIdToUnit[ intent.unitId ];
            let ownIntent = intent.ownIntent || ( unit.playerId === newOwners[ unit.id ] ? intent : null );
            if ( ownIntent && ownIntent.outcome === Intent.Outcome.Withdrawn ) ownIntent = { toX: unit.x, toY: unit.y }; // it had no effect on the others, as if it was holding //
            return { unitId: unit.id, playerId: unit.playerId, from: [ unit.x, unit.y ].toString(), to: ownIntent ? [ ownIntent.toX, ownIntent.toY ].toString() : null };
        } );
        let unitIdToIntent = {}, targetToIntents = {};
        intents.forEach( function( intent ) {
            unitIdToIntent[ intent.unitId ] = intent;
            if ( intent.to && intent.from !== intent.to ) ( targetToIntents[ intent.to ] ||= [] ).push( intent );
        } );
        function getAttackers( intent ) { return ( targetToIntents[ intent.from ] || [] ).filter( function( other ) { return other.playerId !== intent.playerId; } ); }
        function getDefenders( intent ) { return ( targetToIntents[ intent.from ] || [] ).filter( function( other ) { return other.playerId === intent.playerId; } ); }
        let previousCells = new Set( intents.map( function( intent ) { return intent.from; } ) );

        let captures = [], tactics = [];
        roundRecord.units.forEach( function( unit ) {
            let intent = unitIdToIntent[ unit.id ];
            if ( !intent ) return;
            function add( tactic, playerId ) { tactics.push( { tactic: tactic, unitId: unit.id, playerId: playerId, x: unit.x, y: unit.y } ); }

            if ( unit.playerId !== intent.playerId ) {
                captures.push( { unitId: unit.id, playerId: unit.playerId, isNeutral: intent.playerId === finder.#neutralPlayerId } );
                let isLeaving = intent.to && intent.from !== intent.to && !previousCells.has( intent.to );
                if ( isLeaving && targetToIntents[ intent.to ].some( function( other ) { return other.playerId === unit.playerId; } ) ) add( TacticFinder.Tactic.Pincer, unit.playerId );
                let attackers = getAttackers( intent ).filter( function( other ) { return other.playerId === unit.playerId; } ).map( function( other ) { return finder.#getUnit( previousIdToUnit[ other.unitId ] ); } );
                for ( let tactic in finder.#module.tactics ) {
                    if ( finder.#module.tactics[ tactic ]( finder.#getUnit( previousIdToUnit[ unit.id ] ), attackers, finder.#tuning ) ) add( tactic, unit.playerId );
                }
                let defenders = getDefenders( intent );
                let areAllPinned = defenders.every( function( defender ) { return getAttackers( defender ).length > 0; } );
                if ( defenders.length > 0 ) add( areAllPinned ? TacticFinder.Tactic.Pin : TacticFinder.Tactic.Breach, unit.playerId );
            } else if ( [ unit.x, unit.y ].toString() === intent.from && getAttackers( intent ).length > 0 && getDefenders( intent ).length > 0 ) {
                add( TacticFinder.isChokepoint( finder.map.getCell( unit.x, unit.y ) ) ? TacticFinder.Tactic.Chokepoint : TacticFinder.Tactic.Defence, unit.playerId );
            }
        } );
        return { captures: captures, tactics: tactics };
    }
}

class FairnessCheck { // Checks if some rules are fair: the same situation, seen in another way, must end in the same way. It never forbids anything //
    // STATIC PROPERTIES //
    static GAMES_NUMBER = 40;
    static ROUNDS_NUMBER = 12;
    static MAP_LENGTH = 4;
    static Change = Object.freeze({ // What is different the second time: either the list of the units, or the seats of their players (the last one is the neutral player), or the cells
        "Chance":      { question: "The same orders always have the same result" },
        "Order":       { question: "The order of the units does not matter",   sort: function( units ) { return units.reverse(); } },
        "Seats":       { question: "All the players are equal",                getSeat: function( seat ) { return [ 1, 2, 0, 3 ][ seat ]; } },
        "Neutral":     { question: "The neutral units are like the others",    getSeat: function( seat ) { return [ 3, 1, 2, 0 ][ seat ]; } },
        "Place":       { question: "All the places are equal",                 getCoords: function( x, y ) { return [ x + 2, y - 1 ]; } },
        "Direction":   { question: "All the directions are equal",             getCoords: function( x, y ) { return Compass.rotateByMultipleSextants( x, y, 1 ); } },
        "Mirror":      { question: "Left and right are equal",                 getCoords: function( x, y ) { return mirrorCoords( x, y ); } }
    });

    // FUNCTIONS //
    static run( gameModule, tuning = {} ) { // Gets a map from question to answer //
        console.assert( gameModule, "Null argument found on function", gameModule );
        let answers = {};
        for ( let name in FairnessCheck.Change ) {
            let change = FairnessCheck.Change[ name ];
            let failuresNumber = 0;
            for ( let seed = 1; seed <= FairnessCheck.GAMES_NUMBER; ++seed ) {
                if ( !FairnessCheck.#isGameFair( gameModule, tuning, change, seed ) ) ++failuresNumber;
            }
            answers[ change.question ] = failuresNumber === 0 ? "yes" : "NO, in " + failuresNumber + " games out of " + FairnessCheck.GAMES_NUMBER;
        }
        return answers;
    }
    static #isGameFair( gameModule, tuning, { sort, getSeat, getCoords }, seed ) { // Plays the same game twice, the second time with a change, and compares the two after each round //
        console.assert( gameModule && Number.isInteger(seed), "Invalid argument found on function", gameModule, seed );
        /* This shape has no special direction, not even when somebody crosses its edges. A hexagon is different from its mirror image instead */
        let rng = new SeededRandom( seed );
        function createMap() { return new Map( FairnessCheck.MAP_LENGTH, Map.Shape.Rhombus ); }
        let originalMap = createMap();
        function getChangedText( cells ) { return cells.map( function( cell ) { return String( change( cell ) ); } ).sort().join( " " ); }
        function change( cell ) { return getCoords ? originalMap.getCanonicalCoords( ...getCoords( cell.x, cell.y ) ) : [ cell.x, cell.y ]; }

        // Decide where the holes and the units are //
        let holes = [], units = [];
        Object.values( originalMap.cells ).forEach( function( cell ) {
            let number = rng.next();
            if ( number < 0.1 ) holes.push( cell ); else if ( number < 0.6 ) units.push( { cell: cell, seat: Math.floor( rng.next()*4 ) } );
        } );
        units.forEach( function( unit ) { unit.changedCell = change( unit.cell ); unit.changedSeat = getSeat ? getSeat( unit.seat ) : unit.seat; } );
        function createGame( holeCells, unitRecords, gameSeed ) {
            Gamer.counter = 0; // the IDs of the players depend on their seats only
            let game = new Game( [ "A", "B", "C" ].map( function( name ) { return new Gamer( name ); } ), createMap(), Game.Pattern.Empty, gameSeed, gameModule, 1, tuning );
            game.setPosition( { holeCells: holeCells, units: unitRecords } );
            game.playNextRound();
            return game;
        }
        let game = createGame( holes.map( function( cell ) { return [ cell.x, cell.y ]; } ), units.map( function( { cell, seat } ) { return { x: cell.x, y: cell.y, playerId: "p" + ( seat + 1 ) }; } ), seed );
        let changedUnits = sort ? sort( [ ...units ] ) : units;
        let changedGame = createGame( holes.map( change ), changedUnits.map( function( { changedCell, changedSeat } ) { return { x: changedCell[ 0 ], y: changedCell[ 1 ], playerId: "p" + ( changedSeat + 1 ) }; } ), -seed );
        Object.values( game.units ).forEach( function( unit, index ) { units[ index ].unit = unit; } );
        Object.values( changedGame.units ).forEach( function( unit, index ) { changedUnits[ index ].changedUnit = unit; } );

        // Give the same orders in the two games //
        for ( let round = 0; round < FairnessCheck.ROUNDS_NUMBER; ++round ) {
            units.forEach( function( { unit, changedUnit } ) {
                let cells = [ unit.currentCell, ...unit.getSelectableCells() ];
                let cell = cells[ Math.floor( rng.next()*cells.length ) ];
                unit.setTargetIntent( cell );
                changedUnit.setTargetIntent( changedGame.map.getCell( ...change( cell ) ) );
            } );
            game.playNextRound();
            changedGame.playNextRound();
            let areEqual = units.every( function( { unit, changedUnit } ) {
                let seat = Number( unit.currentPlayer.id.slice( 1 ) ) - 1;
                if ( changedGame.lastRound.intents[ changedUnit.id ].outcome !== game.lastRound.intents[ unit.id ].outcome ) return false;
                if ( getChangedText( unit.getVisibleCells() ) !== changedUnit.getVisibleCells().map( function( cell ) { return cell.id; } ).sort().join( " " ) ) return false;
                return changedUnit.currentCell === changedGame.map.getCell( ...change( unit.currentCell ) ) && changedUnit.currentPlayer.id === "p" + ( ( getSeat ? getSeat( seat ) : seat ) + 1 );
            } );
            if ( !areEqual ) return false;
            let haveSameProperties = Object.values( game.players ).every( function( player, seat ) {
                return JSON.stringify( player.properties ) === JSON.stringify( Object.values( changedGame.players )[ getSeat ? getSeat( seat ) : seat ].properties );
            } );
            if ( !haveSameProperties ) return false;
        }
        return true;
    }
}

class Laboratory { // Tries a module //
    // INSTANCE PROPERTIES //
    module;          // the GameModule
    tuning;          // see Round.tuning
    #createRecorder; // function that gets the recorder of a game from its name, or null if there is nothing to record

    // CONSTRUCTOR //
    constructor( gameModule, createRecorder = function() { return null; }, tuning = {} ) {
        console.assert( gameModule && createRecorder, "Null argument found on constructor", gameModule, createRecorder );
        this.module = gameModule;
        this.tuning = tuning;
        this.#createRecorder = createRecorder;
    }

    // METHODS //
    play( name, players, maxRounds, config ) { // Plays one game until there is only one player left. Each player is { name, plan }, and the rest is the same as in GameSettings.getGameConfig() //
        console.assert( name && players && maxRounds > 0 && config, "Invalid argument found on method", this, name, players, maxRounds, config );
        let controller = new ServerController( function() {}, this.#createRecorder( name ) );
        controller.startGame( {
            unknownHoles: false, ...config, module: this.module, tuning: this.tuning,
            players: players.map( function( player ) { return { name: player.name + " (" + player.plan + ")", type: teamPlans[ player.plan ] ? Gamer.Type.External : player.plan }; } )
        } );
        let game = controller.game;
        let gamers = Object.values( game.players ).slice( 0, players.length ); // without the neutral one
        let rng = new SeededRandom( config.seed );
        let teams = gamers.map( function( gamer, seat ) { return teamPlans[ players[ seat ].plan ] ? { plan: teamPlans[ players[ seat ].plan ], team: new Team( gamer, game, rng ) } : null; } ).filter( Boolean );
        let finder = new TacticFinder( controller.buildHeaderRecord(), this.module );
        let result = { names: players.map( function( player ) { return player.name; } ), winner: null, roundsNumber: 0, capturesNumber: 0, tactics: [] };

        while ( result.winner === null && result.roundsNumber < maxRounds ) {
            // All the teams decide before anybody moves //
            teams.flatMap( function( { plan, team } ) { return [ ...team.getPossibleOrders( plan( team ) ) ]; } ).forEach( function( [ unit, cell ] ) { unit.setTargetIntent( cell ); } );
            let previousUnits = controller.buildUnitRecords();
            controller.playNextRound();
            teams.forEach( function( { team } ) { team.look(); } );
            ++result.roundsNumber;

            // Take note of what happened //
            let { captures, tactics } = finder.find( previousUnits, controller.buildRoundRecord() );
            result.capturesNumber += captures.filter( function( capture ) { return !capture.isNeutral; } ).length;
            result.tactics.push( ...tactics.map( function( tactic ) { return tactic.tactic; } ) );
            let remainingGamers = gamers.filter( function( gamer ) { return gamer.getTotalUnits() > 0; } );
            if ( remainingGamers.length === 1 ) result.winner = gamers.indexOf( remainingGamers[ 0 ] );
        }
        controller.closeRecording();
        return result;
    }
    #describe( results ) { // Gets a line of text about some games with the same players //
        console.assert( results && results.length > 0, "Null argument found on method", this, results );
        function getMedian( numbers ) { return numbers.sort( function( a, b ) { return a - b; } )[ numbers.length >> 1 ]; }
        function getAverage( getNumber ) { return results.reduce( function( sum, result ) { return sum + getNumber( result ); }, 0 )/results.length; }
        let outcomes = results[ 0 ].names.map( function( name, seat ) {
            let wonGames = results.filter( function( result ) { return result.winner === seat; } );
            return name + " wins " + Math.round( 100*wonGames.length/results.length ) + "%" + ( wonGames.length > 0 ? " (round " + getMedian( wonGames.map( function( result ) { return result.roundsNumber; } ) ) + ")" : "" );
        } );
        let numbers = { "captures": getAverage( function( result ) { return result.capturesNumber; } ) };
        for ( let tactic of [ ...Object.keys( TacticFinder.Tactic ), ...Object.keys( this.module.tactics ) ] ) {
            numbers[ tactic.toLowerCase() ] = getAverage( function( result ) { return result.tactics.filter( function( name ) { return name === tactic; } ).length; } );
        }
        return outcomes.join( ", " ) + ". In each game: " + Object.entries( numbers ).filter( function( [ name, number ] ) { return name === "captures" || number >= 0.05; } ).map( function( [ name, number ] ) { return name + " " + number.toFixed( 1 ); } ).join( ", " );
    }
    tryMap( designedMap, gamesNumber ) { // Plays some games on a designed map, for each pair of plans. It gets a map from the names of the plans to a description //
        console.assert( designedMap && gamesNumber > 0, "Invalid argument found on method", this, designedMap, gamesNumber );
        let descriptions = {};
        for ( let planA of designedMap.plans.A ) {
            for ( let planB of designedMap.plans.B ) {
                let results = [];
                for ( let seed = 1; seed <= gamesNumber; ++seed ) {
                    results.push( this.play( [ designedMap.name, planA, planB, seed ].join( "-" ), [ { name: "A", plan: planA }, { name: "B", plan: planB } ], designedMap.maxRounds, { seed: seed, position: designedMap.position } ) );
                }
                descriptions[ "A " + planA + ", B " + planB ] = this.#describe( results );
            }
        }
        return descriptions;
    }
    tryWholeGames( type, gamesNumber, maxRounds ) { // Plays some games with the default settings and three equal computer players. It gets their description //
        console.assert( Bot.Type[ type ] && gamesNumber > 0 && maxRounds > 0, "Invalid argument found on method", this, type, gamesNumber, maxRounds );
        let results = [];
        for ( let seed = 1; seed <= gamesNumber; ++seed ) {
            let players = [ "First", "Second", "Third" ].map( function( name ) { return { name: name, plan: type }; } );
            results.push( this.play( [ "whole", type, seed ].join( "-" ), players, maxRounds, { ...new GameSettings().getGameConfig(), seed: seed } ) );
        }
        return this.#describe( results );
    }
}
