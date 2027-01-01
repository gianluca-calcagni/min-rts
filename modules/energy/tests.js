"use strict";

// The tests of this module. tests/tests.html loads them after tests.js, whose functions they use.

const energyModule = GameModule.get( "energy" );

function createEnergyGame( energies, units, tuning = {} ) { // Creates a game where each player has some energy. Each unit is a list: index of the player, x, y //
    let { game, gamers } = createTestGame( 6, Map.Shape.Hexagon, Map.DegreesOfFreedom.Six, energies.length, tuning, energyModule );
    let placedUnits = units.map( function( [ player, x, y ] ) { return placeUnit( game, gamers[ player ], x, y ); } );
    T.assertDeepEqual( gamers.map( function( gamer ) { return gamer.properties.energy; } ), energies.map( function() { return 2; } ), "everybody starts with the same energy" );
    game.playNextRound(); // after the start, whoever has no order holds //
    energies.forEach( function( energy, index ) { gamers[ index ].properties.energy = energy; } );
    return { game: game, gamers: gamers, units: placedUnits, getEnergies: function() { return gamers.map( function( gamer ) { return gamer.properties.energy; } ); } };
}

T.test( "Energy — holding fills the stash, anything else spends it", function() {
    let { game, gamers, units, getEnergies } = createEnergyGame( [ 2, 2 ], [ [ 0, 0, 0 ], [ 0, 3, 0 ], [ 0, 0, 3 ], [ 1, 2, 0 ], [ 1, -3, 0 ] ] );
    units[ 0 ].setTargetIntent( game.map.getCell( 1, 0 ) );
    units[ 3 ].setTargetIntent( game.map.getCell( 1, 0 ) );
    game.playNextRound();
    T.assertEqual( units[ 0 ].currentCell.id, "0,0", "two players want the same cell, so nobody goes" );
    T.assertDeepEqual( getEnergies(), [ 2 - 1 + 2, 2 - 1 + 1 ], "a denied order costs the same as any other" );

    // A defence costs as much as an attack, and the defended unit still gives energy //
    units[ 1 ].setTargetIntent( units[ 3 ].currentCell );
    units[ 4 ].setHoldIntent();
    game.playNextRound();
    T.assertEqual( units[ 3 ].currentPlayer.id, gamers[ 0 ].id, "captured" );
    T.assertDeepEqual( getEnergies(), [ 3 - 1 + 2, 2 + 1 ], "whoever is captured while holding gives nothing to anybody" );
} );

T.test( "Energy — whoever orders more than it can pay wastes everything, and only who holds gives energy", function() {
    let { game, units, getEnergies } = createEnergyGame( [ 1, 0 ], [ [ 0, 0, 0 ], [ 0, 3, 0 ], [ 0, 0, 3 ], [ 1, -3, 0 ] ] );
    let getOutcomes = function( units ) { return units.map( function( unit ) { return game.lastRound.intents[ unit.id ].outcome; } ); };
    [ units[ 0 ], units[ 1 ], units[ 3 ] ].forEach( function( unit ) { unit.setTargetIntent( unit.getSelectableCells()[ 0 ] ); } );
    game.playNextRound();
    T.assertDeepEqual( getOutcomes( units ), [ "Withdrawn", "Withdrawn", "Granted", "Withdrawn" ], "nobody goes" );
    T.assertDeepEqual( getEnergies(), [ 1 - 1 + 1, 0 ], "only the unit on hold gives energy" );
    units[ 0 ].setTargetIntent( units[ 0 ].getSelectableCells()[ 0 ] );
    units[ 1 ].setHoldIntent();
    units[ 3 ].setHoldIntent();
    game.playNextRound();
    T.assertDeepEqual( getOutcomes( units ), [ "Granted", "Granted", "Granted", "Granted" ], "now there is enough" );
    T.assertDeepEqual( getEnergies(), [ 1 - 1 + 2, 1 ], "and holding is enough to start again" );
} );

T.test( "Energy — an order that fails is paid", function() {
    let { game, units, getEnergies } = createEnergyGame( [ 2, 2 ], [ [ 0, 0, 0 ], [ 1, 1, 0 ] ] );
    units[ 0 ].setTargetIntent( units[ 1 ].currentCell );
    units[ 1 ].setTargetIntent( units[ 0 ].currentCell );
    game.playNextRound();
    T.assertDeepEqual( units.map( function( unit ) { return game.lastRound.intents[ unit.id ].outcome; } ), [ "Denied", "Denied" ], "they stop each other" );
    T.assertDeepEqual( getEnergies(), [ 1, 1 ], "both have paid" );
} );

T.test( "Energy — it belongs to the player: a unit that always holds lets a friend always move", function() {
    let { game, units, getEnergies } = createEnergyGame( [ 1 ], [ [ 0, 0, 0 ], [ 0, 0, 3 ] ] );
    for ( let round = 0; round < 10; ++round ) {
        let cell = units[ 0 ].currentCell;
        units[ 0 ].setTargetIntent( units[ 0 ].getSelectableCells().find( function( cell ) { return !cell.currentUnit; } ) );
        units[ 1 ].setHoldIntent();
        game.playNextRound();
        T.assert( units[ 0 ].currentCell !== cell && getEnergies()[ 0 ] === 1, "it has moved, and its friend has paid for it" );
    }
} );

T.test( "Energy — it is never negative, and it follows the orders", function() {
    for ( let seed = 1; seed <= 5; ++seed ) {
        let game = new Game( [ "A", "B", "C" ].map( function( name ) { return new Gamer( name ); } ), new Map( 5 ), Game.Pattern.Kaleido, seed, energyModule );
        game.playNextRound();
        for ( let round = 0; round < 60; ++round ) {
            let players = Object.values( game.players );
            let before = players.map( function( player ) { return { energy: player.properties.energy, units: Object.values( player.units ) }; } );
            Object.values( game.units ).forEach( function( unit ) {
                if ( game.rng.next() < 0.5 ) unit.setTargetIntent( unit.getSelectableCells()[ Math.floor( game.rng.next()*unit.getSelectableCells().length ) ] );
                else unit.setHoldIntent();
            } );
            game.playNextRound();
            players.forEach( function( player, index ) {
                let { energy, units } = before[ index ];
                let holding = units.filter( function( unit ) { let intent = game.lastRound.intents[ unit.id ]; return intent.step.nextCell === intent.currentCell; } );
                let income = holding.filter( function( unit ) { return !game.lastRound.conversions[ unit.id ]; } ).length;
                T.assertEqual( player.properties.energy, Math.max( 0, energy - ( units.length - holding.length ) ) + income, "the sum is right" );
            } );
        }
    }
} );

T.test( "Energy — with a cap, a player never has more energy than units", function() {
    let { game, units, getEnergies } = createEnergyGame( [ 3, 2 ], [ [ 0, 0, 0 ], [ 0, 3, 0 ], [ 0, 0, 3 ], [ 1, 1, 0 ], [ 1, -3, 0 ] ], { cap: true } );
    game.playNextRound();
    T.assertDeepEqual( getEnergies(), [ 3, 2 ], "a full stash does not grow" );
    units[ 1 ].setTargetIntent( game.map.getCell( 3, 1 ) );
    game.playNextRound();
    T.assertDeepEqual( getEnergies(), [ 3, 2 ], "whoever holds fills it again at once" );
    units[ 1 ].setHoldIntent();
    units[ 0 ].setTargetIntent( units[ 3 ].currentCell );
    game.playNextRound();
    T.assertEqual( units[ 3 ].currentPlayer.id, units[ 0 ].currentPlayer.id, "captured" );
    T.assertDeepEqual( getEnergies(), [ 3 - 1 + 2, 1 ], "the winner has room for one point more, the loser for one less" );

    // Whoever has nothing left has no energy //
    let { game: otherGame, units: otherUnits, getEnergies: getOtherEnergies } = createEnergyGame( [ 1, 1 ], [ [ 0, 0, 0 ], [ 1, 1, 0 ] ], { cap: true } );
    otherUnits[ 0 ].setTargetIntent( otherUnits[ 1 ].currentCell );
    otherGame.playNextRound();
    T.assertDeepEqual( getOtherEnergies(), [ 0, 0 ], "nobody holds" );
    T.assertDeepEqual( getUnfairQuestions( energyModule, { cap: true } ), [], "fair" );
} );

T.test( "Energy — only its owner knows it, the recordings contain it, and a game can start from there", function() {
    let recorder = createFakeRecorder(), results = [];
    let controller = new ServerController( function( message ) { if ( message.type === "RoundResult" ) results.push( message ); }, recorder );
    let settings = new GameSettings().getCopyWith( { players: "Hunter,Human", length: "6", module: "energy", seed: "3" } );
    controller.startGame( settings.getGameConfig() );
    for ( let round = 0; round < 12; ++round ) controller.handleSubmitCommands( { playerId: "p2", commands: [] } );
    let [ first, second ] = Object.values( controller.game.players ).map( function( player ) { return player.properties.energy; } );
    T.assertDeepEqual( results.at( -1 ).playerStats.properties, { energy: second }, "its own energy" );
    T.assert( !JSON.stringify( { ...results.at( -1 ), playerStats: null } ).includes( "energy" ), "nothing else mentions it" );
    let recording = new Recording( recorder.lines.join( "\n" ) );
    T.assertDeepEqual( recording.getPlayerProperties( recording.lastState ).p1, { Energy: first }, "the recording has the energy of everybody" );
    T.assertDeepEqual( recording.getPlayerProperties( 0 ).p1, { Energy: 2 }, "from the start" );

    let copy = new ServerController( function() {} );
    copy.startGame( { ...settings.getGameConfig(), position: JSON.parse( JSON.stringify( controller.buildHeaderRecord() ) ) } );
    T.assertDeepEqual( Object.values( copy.game.players ).slice( 0, 2 ).map( function( player ) { return player.properties.energy; } ), [ first, second ], "another game can start from it" );

    // The replay shows it, but a player does not see the one of the others //
    let viewer = createTestViewer( recording );
    viewer.state = recording.lastState;
    viewer.setPlayer( null );
    viewer.renderHeader();
    T.assertEqual( viewer.statsElement.textContent.split( "Energy" ).length, Object.keys( controller.game.players ).length + 1, "everybody, in the whole map" );
    viewer.setPlayer( "p2" );
    viewer.renderHeader();
    T.assertEqual( viewer.statsElement.textContent.split( "Energy" ).length, 2, "one only, from the point of view of a player" );
} );

T.test( "Energy — what a trained player knows, and who was necessary", function() {
    let { playerProperties } = energyModule;
    T.assertDeepEqual( [ [ 0, 8 ], [ 2, 8 ], [ 4, 8 ], [ 8, 8 ], [ 99, 8 ] ].map( function( [ energy, unitsNumber ] ) { return getLevelsOfProperties( { energy: energy }, playerProperties, unitsNumber ).join( "" ); } ), [ "0000", "1000", "1100", "1110", "1111" ], "the levels are for each unit" );

    // The round is played again with the same energy //
    let { game, units } = createEnergyGame( [ 1, 2 ], [ [ 0, 0, 0 ], [ 0, 3, 0 ], [ 1, 1, 0 ], [ 1, -3, 0 ] ] );
    let review = reviewRound( game, [ [ units[ 0 ], 1, 0 ] ] );
    T.assertEqual( review.captures.length, 1, "captured" );
    T.assertDeepEqual( units.slice( 0, 2 ).map( function( unit ) { return review.isNecessary( unit, review.captures[ 0 ] ); } ), [ true, false ], "who was necessary" );
} );

T.test( "Energy — it is fair, and the scripted teams spend only what they have", function() {
    T.assertDeepEqual( getUnfairQuestions( energyModule, {} ), [], "fair" );
    let { game, gamers, units } = createEnergyGame( [ 2, 0 ], [ [ 0, -1, 0 ], [ 0, -3, 0 ], [ 0, -5, 0 ], [ 1, 1, 0 ] ] );
    let team = new Team( gamers[ 0 ], game, new SeededRandom( 1 ) );
    let orders = team.getPossibleOrders( teamPlans.Rush( team ) );
    T.assertDeepEqual( [ ...orders.keys() ].map( function( unit ) { return unit.id; } ), [ units[ 0 ].id, units[ 1 ].id ], "the closest units go, the last one holds" );
} );

T.test( "Energy — the scripted computer players order only what they can pay, the trained ones decide by themselves", function() {
    let controller = new ServerController( function() {} ), mostUnits = 0;
    controller.startGame( { ...new GameSettings().getCopyWith( { length: "7", module: "energy", seed: "3" } ).getGameConfig(), players: [ "A", "B", "C" ].map( function( name ) { return { name: name, type: "Hunter" }; } ) } );
    for ( let round = 0; round < 60; ++round ) {
        controller.playNextRound();
        T.assert( Object.values( controller.game.lastRound.intents ).every( function( intent ) { return intent.outcome !== "Withdrawn"; } ), "nobody wastes its energy" );
        mostUnits = Math.max( mostUnits, ...Object.values( controller.game.players ).slice( 0, 3 ).map( function( player ) { return player.getTotalUnits(); } ) );
    }
    T.assert( mostUnits > 3, "they expand" );
    let gameInit = { mapConfig: { length: 9, shape: "Hexagon", diameter: 17, degreesOfFreedom: "hexagonal" }, holeCells: [], module: { unitProperties: energyModule.unitProperties, playerProperties: energyModule.playerProperties } };
    let units = [ [ 0, 0, true ], [ -3, 0, true ], [ 4, 0, true ], [ 5, 0, false ] ].map( function( [ x, y, isFriendly ] ) { return { unitId: x + "", x: x, y: y, isFriendly: isFriendly, sight: 2, sightDirections: null, revealedCells: [], properties: {} }; } );
    let getCommands = function( limit ) { return new Bot( "Hunter", 1, gameInit ).getCommands( { visibleUnits: units, visibleHoles: [], events: [], playerStats: { playerUnitCount: 3, ordersLimit: limit, properties: { energy: limit } } } ); };
    T.assertDeepEqual( getCommands( 1 ).map( function( command ) { return command.unitId; } ), [ "4" ], "who sees an enemy goes first" );
    T.assertEqual( getCommands( 3 ).length, 3, "everybody, if there is enough" );
} );

T.test( "Energy — the header tells if the orders are too many", function() {
    let play = { playerStats: { playerUnitCount: 3, totalUnitCount: 9, ordersLimit: 2, properties: { energy: 2 } }, playerProperties: energyModule.playerProperties, statsElement: document.createElement( "span" ), pieces: { A: { nextDirection: "east" }, B: { nextDirection: "west" }, C: { nextDirection: null } } };
    play.renderOrdersNumber = Play.prototype.renderOrdersNumber;
    Play.prototype.renderStats.call( play, 0 );
    T.assertEqual( play.statsElement.textContent, "You own 3 of 9 · Energy 2 · Orders 2", "enough" );
    T.assertEqual( play.statsElement.querySelector( ".is-loss" ), null, "no warning" );
    play.pieces.C.nextDirection = "east";
    play.renderOrdersNumber();
    T.assertEqual( play.statsElement.querySelector( ".is-loss" ).textContent, "3", "a warning" );
} );

T.test( "Energy — after too many orders all the pieces stay on hold, until the player gives new ones", function() {
    let play = new Play(), stats = { playerUnitCount: 2, totalUnitCount: 9, ordersLimit: 1, properties: { energy: 1 } };
    let sentCommands = [];
    Object.assign( play, {
        playerId: "p1", connection: {}, playerStats: stats, memory: { save: function() {} },
        sendMessage: function( message ) { sentCommands.push( message.commands.length ); },
        applyRoundResult: function( message ) { this.playerStats = message.playerStats; },
        planOrders: function() { for ( let unitId in this.pieces ) this.pieces[ unitId ].nextDirection = this.orders[ unitId ]?.direction || null; },
        rerender: function() {}, renderStats: function() {}, renderTime: function() {}
    } );
    [ "A", "B" ].forEach( function( unitId, index ) { play.pieces[ unitId ] = new Piece( { unitId: unitId, x: 3*index, y: 0, isFriendly: true } ); } );
    let giveOrders = function( unitIds ) {
        unitIds.forEach( function( unitId ) { play.orders[ unitId ] = Order.createMarch( StepDirection.East ); } );
        play.planOrders();
    };
    giveOrders( [ "A" ] );
    play.submitCommands();
    play.handleRoundResult( { playerStats: stats } );
    T.assertDeepEqual( Object.keys( play.orders ), [ "A" ], "one order can be paid, so it goes on" );
    giveOrders( [ "A", "B" ] );
    play.submitCommands();
    play.handleRoundResult( { playerStats: stats } );
    T.assertDeepEqual( Object.keys( play.orders ), [], "two cannot" );
    play.submitCommands();
    T.assertDeepEqual( sentCommands, [ 1, 2, 0 ], "so they hold in the next round" );
} );

T.test( "Energy — its reward pays whoever gives energy, and whoever spends it pays the same", function() {
    function getDifferences( energy, getOrders, tuning ) { // Compares it with the standard reward //
        let { game, units } = createEnergyGame( [ energy, 0 ], [ [ 0, 0, 0 ], [ 0, 3, 0 ], [ 0, 0, 3 ], [ 1, 1, 0 ] ], tuning );
        let review = reviewRound( game, getOrders( units ) );
        return units.map( function( unit ) { return Math.round( 1000*( energyModule.getReward( "energy", unit, review ) - energyModule.getReward( "attackers", unit, review ) ) )/1000; } );
    }
    T.assertEqual( energyModule.defaultReward, "energy", "by default" );
    T.assertDeepEqual( getDifferences( 2, function( units ) { return [ [ units[ 1 ], 3, 1 ] ]; } ), [ 0.01, -0.01, 0.01, 0.01 ], "one goes, the others hold" );
    T.assertDeepEqual( getDifferences( 2, function( units ) { return [ [ units[ 0 ], 1, 0 ] ]; } ), [ -0.01, 0.01, 0.01, 0 ], "whoever is captured gives nothing" );
    T.assertDeepEqual( getDifferences( 1, function( units ) { return [ [ units[ 1 ], 3, 1 ], [ units[ 2 ], 1, 3 ] ]; } ), [ 0.01, -0.01, -0.01, 0.01 ], "too many orders are paid too" );
    T.assertDeepEqual( getDifferences( 50, function( units ) { return [ [ units[ 1 ], 3, 1 ] ]; } ), [ 0, 0, 0, 0.01 ], "with plenty of energy, one more point is worth nothing" );

    // With the cap: a full stash is worth nothing more, and to capture makes room for more //
    T.assertDeepEqual( getDifferences( 3, function( units ) { return [ [ units[ 1 ], 3, 1 ] ]; }, { cap: true } ), [ 0, 0, 0, 0 ], "the stash is full again at the end of the round" );
    T.assertDeepEqual( getDifferences( 2, function( units ) { return [ [ units[ 1 ], 3, 1 ], [ units[ 2 ], 1, 3 ] ]; }, { cap: true } ), [ 0.01, -0.01, -0.01, 0 ], "it is not full" );
    T.assertDeepEqual( getDifferences( 1, function( units ) { return [ [ units[ 0 ], 1, 0 ] ]; }, { cap: true } ), [ -0.01, 0.01, 0.01, 0 ], "one unit more, and there is room again" );
} );
