"use strict";

// The tests of this module. tests/tests.html loads them after tests.js, whose functions they use.

const blinkersModule = GameModule.get( "blinkers" );

T.test( "Blinkers — a unit sees the cells where it can go at once, and nothing else", function() {
    [ 1, 3, 5 ].forEach( function( front ) {
        let { game, gamers } = createTestGame( 6, Map.Shape.Hexagon, Map.DegreesOfFreedom.Six, 2, { front: front }, blinkersModule );
        let unit = placeUnit( game, gamers[ 0 ], 0, 0 );
        placeUnit( game, gamers[ 1 ], 4, 0 );
        game.playNextRound();
        T.assertEqual( unit.getVisibleCells().length, 7, "without a direction it can go anywhere, so it sees all around" );
        for ( let index of [ 1, 3, 4 ] ) {
            unit.setTargetIntent( unit.currentCell.getAdjacentCells()[ index ] );
            game.playNextRound();
            T.assertDeepEqual(
                unit.getVisibleCells().map( function( cell ) { return cell.id; } ).sort(),
                [ unit.currentCell, ...unit.getSelectableCells().filter( function( cell ) { return unit.canStep( cell ); } ) ].map( function( cell ) { return cell.id; } ).sort(),
                "front " + front + ", towards " + index
            );
            T.assertEqual( unit.getVisibleCells().length, 1 + front, "how many they are" );
        }
    } );
} );

T.test( "Blinkers — nobody knows what happens behind its back", function() {
    let { game, gamers } = createTestGame( 6, Map.Shape.Hexagon, Map.DegreesOfFreedom.Six, 2, {}, blinkersModule );
    let prey = placeUnit( game, gamers[ 0 ], 0, 0 ), hunter = placeUnit( game, gamers[ 1 ], -2, 0 );
    placeUnit( game, gamers[ 0 ], 0, 4 );
    [ prey, hunter ].forEach( function( unit ) { unit.properties.facing = Step.Direction.East; } );
    game.playNextRound();
    hunter.setTargetIntent( game.map.getCell( -1, 0 ) );
    game.playNextRound();
    T.assert( !gamers[ 0 ].canSee( hunter.currentCell ), "the hunter is next to its prey, and it has not been seen" );
    T.assert( gamers[ 1 ].canSee( prey.currentCell ), "the hunter sees its prey" );

    // To look behind, the prey must spend a round //
    prey.setTargetIntent( hunter.currentCell );
    game.playNextRound();
    T.assert( gamers[ 0 ].canSee( hunter.currentCell ), "it has turned" );
    T.assertEqual( prey.currentCell.id, "0,0", "without moving" );
    hunter.setTargetIntent( prey.currentCell );
    game.playNextRound();
    T.assertEqual( prey.currentPlayer.id, gamers[ 1 ].id, "captured" );
    T.assertEqual( prey.properties.facing, Step.Direction.West, "it keeps its direction, so its new owner sees what it was looking at" );
} );

T.test( "Blinkers — it has the rest of the module facing, and it is fair", function() {
    T.assertDeepEqual( Object.keys( blinkersModule.options ), [ "majority", "front", "turn", "depth" ], "options" );
    T.assertDeepEqual( [ blinkersModule.styles, Object.keys( blinkersModule.tactics ) ], [ [ "facing/style.css" ], [ "Flank" ] ], "looks and tactics" );
    [ { front: 1 }, { front: 3 }, { front: 1, depth: 2 }, { front: 5, depth: 2 } ].forEach( function( tuning ) { T.assertDeepEqual( getUnfairQuestions( blinkersModule, tuning ), [], JSON.stringify( tuning ) ); } );
} );
