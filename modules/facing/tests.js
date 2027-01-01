"use strict";

// The tests of this module. tests/tests.html loads them after tests.js, whose functions they use.

const facingModule = GameModule.get( "facing" );

T.test( "Facing — which cells are in front, and how much a unit turns", function() {
    // The unit looks at the first adjacent cell. For each setting: where it looks after wanting each of the six cells, and if it has gone there //
    [ { front: 5, turn: 3, looks: [ 0, 1, 2, 3, 4, 5 ], steps: [ 1, 1, 1, 0, 1, 1 ] },
      { front: 5, turn: 1, looks: [ 0, 1, 2, 1, 4, 5 ], steps: [ 1, 1, 1, 0, 1, 1 ] },
      { front: 3, turn: 3, looks: [ 0, 1, 2, 3, 4, 5 ], steps: [ 1, 1, 0, 0, 0, 1 ] },
      { front: 3, turn: 1, looks: [ 0, 1, 1, 1, 5, 5 ], steps: [ 1, 1, 0, 0, 0, 1 ] },
      { front: 1, turn: 2, looks: [ 0, 1, 2, 2, 4, 5 ], steps: [ 1, 0, 0, 0, 0, 0 ] } ].forEach( function( { front, turn, looks, steps } ) {
        steps.forEach( function( isStepping, wantedIndex ) {
            let { game, gamers } = createTestGame( 5, Map.Shape.Hexagon, Map.DegreesOfFreedom.Six, 2, { front: front, turn: turn }, facingModule );
            let unit = placeUnit( game, gamers[ 0 ], 0, 0 );
            unit.properties.facing = orderedDirValues[ 0 ];
            let cell = unit.currentCell, wantedCell = cell.getAdjacentCells()[ wantedIndex ];
            unit.setTargetIntent( wantedCell );
            game.playNextRound();
            let name = "front " + front + ", turn " + turn + ", cell " + wantedIndex + ": ";
            T.assertEqual( unit.currentCell === wantedCell, !!isStepping, name + "it steps" );
            T.assertEqual( unit.properties.facing, orderedDirValues[ looks[ wantedIndex ] ], name + "it looks" );
            T.assertEqual( game.lastRound.intents[ unit.id ].outcome, isStepping ? Intent.Outcome.Granted : Intent.Outcome.Withdrawn, name + "the outcome" );
        } );
    } );
});

T.test( "Facing — the first direction is free, and whoever is turning has no effect on the others", function() {
    let { game, gamers } = createTestGame( 5, Map.Shape.Hexagon, Map.DegreesOfFreedom.Six, 2, { front: 3 }, facingModule );
    let target = placeUnit( game, gamers[ 1 ], 0, 0 );
    let [ first, second, , fourth ] = target.currentCell.getAdjacentCells();
    let attacker = placeUnit( game, gamers[ 0 ], first.x, first.y );
    let defender = placeUnit( game, gamers[ 1 ], fourth.x, fourth.y );
    defender.properties.facing = orderedDirValues[ 3 ]; // it looks away //
    [ attacker, defender ].forEach( function( unit ) { unit.setTargetIntent( target.currentCell ); } );
    game.playNextRound();
    T.assertEqual( target.currentPlayer.id, gamers[ 0 ].id, "a defender that must turn does not defend" );
    T.assertEqual( attacker.properties.facing, orderedDirValues[ 3 ], "the attacker looks at its target" );

    // Two units want the same free cell, but one of them must turn //
    let loser = placeUnit( game, gamers[ 1 ], ...second.getAdjacentCells()[ 1 ].id.split( "," ).map( Number ) );
    loser.properties.facing = orderedDirValues[ 1 ];
    attacker.properties.facing = null;
    [ attacker, loser ].forEach( function( unit ) { unit.setTargetIntent( second ); } );
    game.playNextRound();
    T.assertEqual( attacker.currentCell.id, second.id, "nobody else wants the cell" );
    T.assertEqual( loser.properties.facing, orderedDirValues[ 4 ], "the other one has turned" );
});

T.test( "Facing — whoever turns earns nothing, and a round is played again with the same directions", function() {
    let { game, gamers } = createTestGame( 5, Map.Shape.Hexagon, Map.DegreesOfFreedom.Six, 2, { front: 1 }, facingModule );
    let [ target, attacker, turner ] = [ [ 1, 0, 0, 0 ], [ 0, -1, 0, 1 ], [ 0, 1, 0, 1 ] ].map( function( [ gamer, x, y, direction ] ) {
        let unit = placeUnit( game, gamers[ gamer ], x, y );
        unit.properties.facing = orderedDirValues[ direction ];
        return unit;
    } );
    placeUnit( game, gamers[ 1 ], 0, 4 );
    let review = reviewRound( game, [ [ attacker, 0, 0 ], [ turner, 0, 0 ] ] );
    T.assertDeepEqual( review.captures[ 0 ].attackers.map( function( unit ) { return unit.id; } ), [ attacker.id ], "whoever is turning does not attack" );
    T.assertDeepEqual( [ attacker, turner ].map( function( unit ) { return review.isNecessary( unit, review.captures[ 0 ] ); } ), [ true, false ], "who was necessary" );
    T.assertEqual( target.currentPlayer.id, gamers[ 0 ].id, "captured" );
});

T.test( "Facing — a captured unit keeps its direction, and a circle needs units that look at each other", function() {
    let { game, gamers } = createTestGame( 5, Map.Shape.Hexagon, Map.DegreesOfFreedom.Six, 2, { front: 1 }, facingModule );
    let units = [ placeUnit( game, gamers[ 0 ], 0, 0 ), placeUnit( game, gamers[ 1 ], ...game.map.getCell( 0, 0 ).getAdjacentCells()[ 1 ].id.split( "," ).map( Number ) ) ];
    units[ 0 ].properties.facing = orderedDirValues[ 1 ];
    units[ 1 ].properties.facing = orderedDirValues[ 0 ];
    units.forEach( function( unit, index ) { unit.setTargetIntent( units[ 1 - index ].currentCell ); } );
    game.playNextRound();
    T.assertEqual( units[ 1 ].currentPlayer.id, gamers[ 0 ].id, "attacked from a side, it could not attack back" );
    T.assertEqual( units[ 1 ].properties.facing, orderedDirValues[ 4 ], "but it has turned" );
});

T.test( "Facing — the players know the direction of the units in sight only", function() {
    [ false, true ].forEach( function( isMirrored ) {
        let controller = new ServerController( function() {} );
        let settings = new GameSettings().getCopyWith( { players: "External,External", length: "6", module: "facing", front: "3", seed: "4" } );
        controller.startGame( settings.getGameConfig() );
        if ( isMirrored ) Object.values( controller.game.players )[ 1 ].isMirrored = true;
        let game = controller.game, turnedNumber = 0;
        for ( let round = 0; round < 60; ++round ) {
            Object.values( game.units ).forEach( function( unit ) { unit.setTargetIntent( unit.getSelectableCells()[ Math.floor( game.rng.next()*unit.getSelectableCells().length ) ] ); } );
            controller.playNextRound();
            Object.values( game.players ).slice( 0, 2 ).forEach( function( player ) {
                let result = controller.buildRoundResult( player.id, true );
                result.visibleUnits.forEach( function( record ) {
                    let unit = game.units[ record.unitId ];
                    let coords = globalToLocal( ...unit.currentCell.getAdjacentCells()[ orderedDirValues.indexOf( unit.properties.facing ) ].id.split( "," ).map( Number ), player, game.map.length, game.map.shape );
                    let expected = new Map( game.map.length, getLocalShape( game.map.shape, player ) ).getCell( record.x, record.y );
                    T.assertEqual( new Step( expected, expected.parentMap.getCell( ...coords ) ).direction, record.properties.facing, "the direction is the one seen by the player" );
                } );
                turnedNumber += result.events.filter( function( event ) { return event.eventType === GameEvent.Type.Withdrawn; } ).length;
            } );
        }
        T.assert( turnedNumber > 10, "some units have turned" );
        let records = controller.buildUnitRecords();
        T.assertDeepEqual( records.map( function( record ) { return record.properties?.facing; } ), Object.values( game.units ).map( function( unit ) { return unit.properties.facing || undefined; } ), "the recording has the directions" );

        // A game can start from there //
        let copy = new ServerController( function() {} );
        copy.startGame( { ...settings.getGameConfig(), position: JSON.parse( JSON.stringify( controller.buildHeaderRecord() ) ) } );
        T.assertDeepEqual( copy.buildUnitRecords().map( function( record ) { return record.properties?.facing; } ), records.map( function( record ) { return record.properties?.facing; } ), "and another game can start from them" );
    } );
});

T.test( "Facing — a blind unit that turns discovers nothing", function() {
    let gamers = [ new Gamer( "A" ), new Gamer( "B" ) ];
    let game = new Game( gamers, new Map( 5 ), Game.Pattern.Empty, 1, getModuleWithSight( function() { return 0; }, "facing" ), 1, { front: 3 } );
    let unit = placeUnit( game, gamers[ 0 ], 0, 0 ), hidden = placeUnit( game, gamers[ 1 ], ...game.map.getCell( 0, 0 ).getAdjacentCells()[ 3 ].id.split( "," ).map( Number ) );
    unit.properties.facing = orderedDirValues[ 0 ];
    unit.setTargetIntent( hidden.currentCell );
    game.playNextRound();
    T.assertEqual( unit.revealedCells.length, 0, "it has not touched anybody" );
    T.assertEqual( hidden.currentPlayer.id, gamers[ 1 ].id, "nobody was captured" );
});

T.test( "Facing — it is fair, unless the units turn slowly", function() {
    [ 5, 3, 1 ].forEach( function( front ) { T.assertDeepEqual( getUnfairQuestions( facingModule, { front: front } ), [], "with a front of " + front ); } );
    T.assertDeepEqual( getUnfairQuestions( facingModule, { front: 3, turn: 1 } ), [ "Left and right are equal" ], "whoever turns slowly must choose a side" );
} );

T.test( "Facing — the laboratory finds the flanks", function() {
    let results = [ "north-east", "west" ].map( function( facing ) {
        let controller = new ServerController( function() {} );
        let position = { config: { length: 4, shape: "Hexagon", degreesOfFreedom: "hexagonal" }, holeCells: [], units: [ { x: 0, y: 0, playerId: "p1" }, { x: 1, y: 0, playerId: "p2", properties: { facing: facing } } ] };
        controller.startGame( { ...new GameSettings( "facing" ).getCopyWith( { players: "External,External" } ).getGameConfig(), position: position } );
        let units = Object.values( controller.game.units );
        units[ 0 ].setTargetIntent( units[ 1 ].currentCell );
        let previousUnits = controller.buildUnitRecords();
        let finder = new TacticFinder( controller.buildHeaderRecord(), facingModule );
        controller.playNextRound();
        return finder.find( previousUnits, controller.buildRoundRecord() ).tactics.map( function( tactic ) { return tactic.tactic; } ).join();
    } );
    T.assertDeepEqual( results, [ "Flank", "" ], "only the unit that was looking elsewhere is flanked" );
} );

T.test( "Facing — the board shows where each piece looks", function() {
    let unitElement = document.createElement( "span" );
    setProperties( unitElement, { facing: "east" } );
    T.assertEqual( unitElement.getAttribute( "data-property-facing" ), "east", "the stylesheet can see it" );
    setProperties( unitElement, {} );
    T.assertEqual( unitElement.getAttributeNames().length, 0, "and it can be removed" );
} );
