"use strict";

// MINIMAL TEST HARNESS (no external dependencies) //

const TestHarness = {
    passed: 0,
    failed: 0,
    errors: [],
    currentTest: "",

    assert( condition, message ) {
        if ( condition ) {
            ++this.passed;
        } else {
            ++this.failed;
            this.errors.push( this.currentTest + ": " + message );
        }
    },

    assertEqual( actual, expected, message ) {
        this.assert( actual === expected,
            message + " — expected " + JSON.stringify(expected) + ", got " + JSON.stringify(actual) );
    },

    assertArrayEqual( actual, expected, message ) {
        let ok = Array.isArray(actual) && Array.isArray(expected) &&
                 actual.length === expected.length &&
                 actual.every( (v, i) => v === expected[i] );
        this.assert( ok,
            message + " — expected [" + expected + "], got [" + actual + "]" );
    },

    assertDeepEqual( actual, expected, message ) {
        this.assertEqual( JSON.stringify( actual ), JSON.stringify( expected ), message );
    },

    test( name, fn ) {
        this.currentTest = name;
        try {
            fn();
        } catch ( e ) {
            ++this.failed;
            this.errors.push( name + ": EXCEPTION — " + e.message + "\n" + e.stack );
        }
    },

    report() {
        let el = document.getElementById( "results" );
        let html = "";
        if ( this.errors.length > 0 ) {
            html += '<div class="fail">FAILURES:</div>';
            this.errors.forEach( function( err ) {
                html += '<div class="fail">  ✗ ' + err.replace(/\n/g, "<br>  ") + '</div>';
            });
        }
        let status = this.failed === 0 ? "pass" : "fail";
        html += '<div class="summary ' + status + '">' +
                this.passed + ' passed, ' + this.failed + ' failed, ' +
                (this.passed + this.failed) + ' total</div>';
        el.innerHTML = html;
        console.log( (this.failed === 0 ? "ALL TESTS PASSED" : "FAILURES DETECTED") +
                      " — " + this.passed + " passed, " + this.failed + " failed" );
    }
};

const T = TestHarness;

// TEST HELPERS //

function createTestGame( mapLength, shape, dof, numGamers, tuning ) {
    mapLength = mapLength || 5;
    shape = shape || Map.Shape.Hexagon;
    dof = dof || Map.DegreesOfFreedom.Six;
    numGamers = numGamers || 2;
    Gamer.counter = 0;
    let gamers = [];
    for ( let i = 0; i < numGamers; ++i ) {
        gamers.push( new Gamer( "G" + (i+1), Gamer.Type.Passive ) );
    }
    let map = new Map( mapLength, shape, dof );
    let game = new Game( gamers, map, Game.Pattern.Empty, undefined, gameRules, 1, tuning );
    // Clear all starting units for full control
    clearAllUnits( game );
    return { game: game, gamers: gamers, map: map };
}

function clearAllUnits( game ) {
    for ( let unitId in game.units ) {
        let unit = game.units[ unitId ];
        unit.currentCell.removeCurrentUnit();
        unit.currentPlayer.removeUnit( unit );
    }
    game.units = {};
}

function placeUnit( game, gamer, x, y ) {
    let cell = game.map.getCell( x, y );
    console.assert( !cell.currentUnit, "Cell already occupied at (" + x + "," + y + ")" );
    console.assert( !cell.isHole, "Cannot place unit on hole at (" + x + "," + y + ")" );
    let unit = new Unit( game, gamer, cell );
    gamer.addUnit( unit );
    game.units[ unit.id ] = unit;
    return unit;
}

// COORDINATE MATH TESTS //

T.test( "Compass.getSextant — all 6 sextants plus center", function() {
    T.assertEqual( Compass.getSextant( 0, 0 ),  null,                     "center" );
    T.assertEqual( Compass.getSextant( -1, 2 ), Compass.Sextant.North,     "north" );
    T.assertEqual( Compass.getSextant( 1, 1 ),  Compass.Sextant.NorthEast, "north-east" );
    T.assertEqual( Compass.getSextant( 2, -1 ), Compass.Sextant.SouthEast, "south-east" );
    T.assertEqual( Compass.getSextant( 1, -2 ), Compass.Sextant.South,     "south" );
    T.assertEqual( Compass.getSextant( -1, -1 ),Compass.Sextant.SouthWest, "south-west" );
    T.assertEqual( Compass.getSextant( -2, 1 ), Compass.Sextant.NorthWest, "north-west" );
});

T.test( "Compass.getSextant — boundary cases", function() {
    // On the exact boundary between sextants
    T.assertEqual( Compass.getSextant( 0, 3 ),  Compass.Sextant.North,     "north axis (0,3)" );
    T.assertEqual( Compass.getSextant( 3, 0 ),  Compass.Sextant.NorthEast, "NE axis (3,0)" );
    T.assertEqual( Compass.getSextant( 0, -3 ), Compass.Sextant.South,     "south axis (0,-3)" );
    T.assertEqual( Compass.getSextant( -3, 0 ), Compass.Sextant.SouthWest, "SW axis (-3,0)" );
});

T.test( "Compass.rotateByMultipleSextants — all 6 rotations", function() {
    let x = 2, y = 1;
    T.assertArrayEqual( Compass.rotateByMultipleSextants( x, y, 0 ), [  2,  1 ], "0 turns (identity)" );
    T.assertArrayEqual( Compass.rotateByMultipleSextants( x, y, 1 ), [  3, -2 ], "1 turn CW" );
    T.assertArrayEqual( Compass.rotateByMultipleSextants( x, y, 2 ), [  1, -3 ], "2 turns CW" );
    T.assertArrayEqual( Compass.rotateByMultipleSextants( x, y, 3 ), [ -2, -1 ], "3 turns CW (180°)" );
    T.assertArrayEqual( Compass.rotateByMultipleSextants( x, y, 4 ), [ -3,  2 ], "4 turns CW" );
    T.assertArrayEqual( Compass.rotateByMultipleSextants( x, y, 5 ), [ -1,  3 ], "5 turns CW" );
    T.assertArrayEqual( Compass.rotateByMultipleSextants( x, y, 6 ), [  2,  1 ], "6 turns = identity" );
});

T.test( "Compass.rotateByMultipleSextants — negative turns", function() {
    let x = 2, y = 1;
    T.assertArrayEqual( Compass.rotateByMultipleSextants( x, y, -1 ), [ -1,  3 ], "-1 turn = 5 CW" );
    T.assertArrayEqual( Compass.rotateByMultipleSextants( x, y, -3 ), [ -2, -1 ], "-3 turns = 3 CW" );
});

T.test( "Compass.rotateByMultipleSextants — round-trip identity", function() {
    // 6 successive single-sextant rotations should return to origin
    let coords = [ 3, -1 ];
    for ( let i = 0; i < 6; ++i ) {
        coords = Compass.rotateByMultipleSextants( coords[0], coords[1], 1 );
    }
    T.assertArrayEqual( coords, [ 3, -1 ], "6 clockwise single rotations = identity" );
});

// RANDOM NUMBER TESTS //

T.test( "SeededRandom — same numbers as the reference code of xoshiro128**", function() {
    /* Calculated with the C code of its authors */
    let seedToNumbers = {
        0:          [ 3809008728, 1133695204, 53579671, 2891528803, 139681546, 2203266335 ],
        42:         [ 2837322924, 544945897, 479756282, 3500138142, 339756180, 113173290 ],
        2147483647: [ 4273413024, 512412270, 2725035094, 3323596758, 4045068010, 1250192254 ]
    };
    for ( let seed in seedToNumbers ) {
        let rng = new SeededRandom( Number( seed ) );
        let numbers = seedToNumbers[ seed ].map( function() { return rng.next() * 4294967296; } );
        T.assertArrayEqual( numbers, seedToNumbers[ seed ], "seed " + seed );
    }
});

T.test( "Kaleido — a seed always gives the same map", function() {
    let game = new Game( [ new Gamer( "A" ), new Gamer( "B" ), new Gamer( "C" ) ], new Map( 9 ), Game.Pattern.Kaleido, 42 );
    let holeIds = Object.values( game.map.cells ).filter( function( cell ) { return cell.isHole; } ).map( function( cell ) { return cell.id; } ).sort();
    let unitCellIds = Object.values( game.units ).map( function( unit ) { return unit.currentCell.id; } ).sort();
    T.assertEqual( holeIds.join( " " ), "-2,-4 -2,6 -4,-2 -4,6 -6,2 -6,4 2,-6 2,4 4,-6 4,2 6,-2 6,-4", "holes" );
    T.assertEqual( unitCellIds.join( " " ), "-1,-3 -1,0 -1,1 -1,4 -2,0 -2,2 -3,-1 -3,4 -4,1 -4,3 -4,4 -8,0 -8,8 0,-1 0,-2 0,-4 0,-8 0,0 0,1 0,2 0,8 1,-1 1,-4 1,0 1,3 2,-2 2,0 3,-4 3,1 4,-1 4,-3 4,0 8,-8 8,0", "units" );
});

// MAP TESTS //

T.test( "Map.getCanonicalCoords — hexagon wrapping", function() {
    let map = new Map( 3, Map.Shape.Hexagon );
    // Center stays at center
    T.assertArrayEqual( map.getCanonicalCoords( 0, 0 ), [ 0, 0 ], "center unchanged" );
    // Interior point stays unchanged
    T.assertArrayEqual( map.getCanonicalCoords( 1, 1 ), [ 1, 1 ], "interior unchanged" );
    // Point beyond north edge wraps
    let wrapped = map.getCanonicalCoords( 0, 3 );
    T.assert( map.isValidCanonicalPosition( wrapped[0], wrapped[1] ), "north wrap is valid" );
    // Point beyond south edge wraps
    wrapped = map.getCanonicalCoords( 0, -3 );
    T.assert( map.isValidCanonicalPosition( wrapped[0], wrapped[1] ), "south wrap is valid" );
    // Point beyond NE edge wraps
    wrapped = map.getCanonicalCoords( 3, 0 );
    T.assert( map.isValidCanonicalPosition( wrapped[0], wrapped[1] ), "NE wrap is valid" );
});

T.test( "Map.isValidCanonicalPosition — it agrees with the cells of the map, edges included", function() {
    [ Map.Shape.Hexagon, Map.Shape.Rhombus, Map.Shape.Square ].forEach( function( shape ) {
        let map = new Map( 4, shape );
        for ( let y = -5; y <= 5; ++y ) {
            for ( let x = -5; x <= 5; ++x ) {
                T.assertEqual( map.isValidCanonicalPosition( x, y ), Object.hasOwn( map.cells, [x,y].toString() ), shape + " " + [x,y] );
            }
        }
    } );
} );

T.test( "Map.getCanonicalCoords — hexagon wrapping is idempotent", function() {
    let map = new Map( 4, Map.Shape.Hexagon );
    // Wrapping an already-canonical point should return the same point
    let canonical = map.getCanonicalCoords( 1, 2 );
    let rewrapped = map.getCanonicalCoords( canonical[0], canonical[1] );
    T.assertArrayEqual( canonical, rewrapped, "re-wrapping canonical coords is identity" );
});

T.test( "Map.getCanonicalCoords — rhombus wrapping", function() {
    let map = new Map( 4, Map.Shape.Rhombus );
    let diameter = map.diameter; // 2*4-1 = 7
    // Interior stays unchanged
    T.assertArrayEqual( map.getCanonicalCoords( 0, 0 ), [ 0, 0 ], "center unchanged" );
    // Wrapping x by diameter
    let wrapped = map.getCanonicalCoords( 4, 0 );
    T.assertArrayEqual( wrapped, map.getCanonicalCoords( 4 - diameter, 0 ), "x wraps by diameter" );
    // Wrapping y by diameter
    wrapped = map.getCanonicalCoords( 0, 4 );
    T.assertArrayEqual( wrapped, map.getCanonicalCoords( 0, 4 - diameter ), "y wraps by diameter" );
});

T.test( "Map.isHole — hexagonal (DoF=6) has no holes", function() {
    T.assertEqual( isHole( 0, 0, Map.DegreesOfFreedom.Six ), false, "origin not a hole" );
    T.assertEqual( isHole( 1, 1, Map.DegreesOfFreedom.Six ), false, "(1,1) not a hole" );
    T.assertEqual( isHole( 3, 5, Map.DegreesOfFreedom.Six ), false, "(3,5) not a hole" );
});

T.test( "Map.isHole — tetragonal (DoF=4) has holes", function() {
    T.assertEqual( isHole( 0, 0, Map.DegreesOfFreedom.Four ), true,  "(0,0) is a hole" );
    T.assertEqual( isHole( 1, 0, Map.DegreesOfFreedom.Four ), false, "(1,0) is not a hole" );
    T.assertEqual( isHole( 2, 0, Map.DegreesOfFreedom.Four ), true,  "(2,0) is a hole" );
    T.assertEqual( isHole( 1, 1, Map.DegreesOfFreedom.Four ), false, "(1,1) is not a hole" );
    T.assertEqual( isHole( 2, 2, Map.DegreesOfFreedom.Four ), true,  "(2,2) is a hole" );
});

// CELL TESTS //

T.test( "Cell.distanceFrom — adjacent cells have distance 1", function() {
    let map = new Map( 5, Map.Shape.Hexagon );
    let center = map.getCell( 0, 0 );
    let north  = map.getCell( 0, 1 );
    let ne     = map.getCell( 1, 0 );
    T.assertEqual( center.distanceFrom( north ), 1, "distance to north neighbor" );
    T.assertEqual( center.distanceFrom( ne ),    1, "distance to NE neighbor" );
    T.assertEqual( north.distanceFrom( center ), 1, "distance is symmetric" );
});

T.test( "Cell.distanceFrom — across torus boundary (hexagon)", function() {
    let map = new Map( 3, Map.Shape.Hexagon );
    // diameter = 5, length = 3
    // Cell at edge: (2, 0). Opposite edge cell wraps around.
    let edgeCell = map.getCell( 2, 0 );
    let center   = map.getCell( 0, 0 );
    let dist = edgeCell.distanceFrom( center );
    T.assertEqual( dist, 2, "edge to center distance" );

    // Cells on opposite edges should be closer via wrapping than straight-line
    let farCell = map.getCell( -2, 2 );
    let wrapDist = edgeCell.distanceFrom( farCell );
    T.assert( wrapDist <= map.diameter, "wrap distance should not exceed diameter" );
});

T.test( "Cell.distanceFrom — distance to self is 0", function() {
    let map = new Map( 4, Map.Shape.Hexagon );
    let cell = map.getCell( 1, -1 );
    T.assertEqual( cell.distanceFrom( cell ), 0, "distance to self" );
});

T.test( "Cell.getAdjacentCells — returns 6 cells at interior", function() {
    let map = new Map( 5, Map.Shape.Hexagon );
    let center = map.getCell( 0, 0 );
    let adj = center.getAdjacentCells();
    T.assertEqual( adj.length, 6, "6 adjacent cells at center" );
});

T.test( "Cell.getAdjacentCells — at map edge wraps correctly (hexagon)", function() {
    let map = new Map( 3, Map.Shape.Hexagon );
    // Cell at the edge of the hexagon
    let edgeCell = map.getCell( 2, 0 );
    let adj = edgeCell.getAdjacentCells();
    T.assertEqual( adj.length, 6, "edge cell still has 6 neighbors" );
    // All neighbors should be valid canonical cells
    adj.forEach( function( neighbor, i ) {
        T.assert( map.isValidCanonicalPosition( neighbor.x, neighbor.y ),
            "neighbor " + i + " at (" + neighbor.x + "," + neighbor.y + ") is canonical" );
    });
});

T.test( "Cell.getAdjacentCells — no duplicates", function() {
    let map = new Map( 3, Map.Shape.Hexagon );
    let cell = map.getCell( 2, -1 );
    let adj = cell.getAdjacentCells();
    let ids = adj.map( function(c) { return c.id; } );
    let unique = ids.filter( function(id, i) { return ids.indexOf(id) === i; } );
    T.assertEqual( unique.length, 6, "all 6 neighbors are distinct" );
});

// CONFLICT RESOLUTION TESTS //

T.test( "Resolution — one unit moving to empty cell: granted", function() {
    let t = createTestGame();
    let g = t.gamers;
    let unitA = placeUnit( t.game, g[0], 0, 0 );
    let targetCell = t.game.map.getCell( 1, 0 );
    unitA.setTargetIntent( targetCell );
    let intent = unitA.currentIntent;
    t.game.playNextRound();
    T.assertEqual( intent.outcome, Intent.Outcome.Granted, "move to empty cell granted" );
    T.assertEqual( unitA.currentCell.id, targetCell.id, "unit moved to target cell" );
});

T.test( "Resolution — hold intent when not contested: granted", function() {
    let t = createTestGame();
    let g = t.gamers;
    let unitA = placeUnit( t.game, g[0], 0, 0 );
    unitA.setHoldIntent();
    let intent = unitA.currentIntent;
    t.game.playNextRound();
    T.assertEqual( intent.outcome, Intent.Outcome.Granted, "hold granted" );
    T.assertEqual( unitA.currentCell.x, 0, "unit stayed at x=0" );
    T.assertEqual( unitA.currentCell.y, 0, "unit stayed at y=0" );
});

T.test( "Resolution — two units contesting same empty cell: both denied", function() {
    let t = createTestGame();
    let g = t.gamers;
    let unitA = placeUnit( t.game, g[0], -1, 0 );
    let unitB = placeUnit( t.game, g[1],  1, 0 );
    let targetCell = t.game.map.getCell( 0, 0 );
    unitA.setTargetIntent( targetCell );
    unitB.setTargetIntent( targetCell );
    let intentA = unitA.currentIntent;
    let intentB = unitB.currentIntent;
    t.game.playNextRound();
    T.assertEqual( intentA.outcome, Intent.Outcome.Denied, "A denied" );
    T.assertEqual( intentB.outcome, Intent.Outcome.Denied, "B denied" );
    T.assertEqual( intentA.denyReason, Intent.DenyReason.MovementBlock, "A denied for movement block" );
});

T.test( "Resolution — circular intent loop: both denied", function() {
    let t = createTestGame();
    let g = t.gamers;
    let unitA = placeUnit( t.game, g[0], 0, 0 );
    let unitB = placeUnit( t.game, g[1], 1, 0 );
    // A targets B's cell, B targets A's cell → circular loop
    unitA.setTargetIntent( t.game.map.getCell( 1, 0 ) );
    unitB.setTargetIntent( t.game.map.getCell( 0, 0 ) );
    let intentA = unitA.currentIntent;
    let intentB = unitB.currentIntent;
    t.game.playNextRound();
    T.assertEqual( intentA.outcome, Intent.Outcome.Denied, "A denied" );
    T.assertEqual( intentB.outcome, Intent.Outcome.Denied, "B denied" );
    T.assertEqual( intentA.denyReason, Intent.DenyReason.CircularLoop, "A denied for circular loop" );
    T.assertEqual( intentB.denyReason, Intent.DenyReason.CircularLoop, "B denied for circular loop" );
});

T.test( "Resolution — unit attacking enemy: conversion happens", function() {
    let t = createTestGame();
    let g = t.gamers;
    let unitA = placeUnit( t.game, g[0], 0, 0 );
    let unitB = placeUnit( t.game, g[1], 1, 0 );
    // A attacks B
    unitA.setTargetIntent( t.game.map.getCell( 1, 0 ) );
    // B holds
    unitB.setHoldIntent();
    let intentA = unitA.currentIntent;
    t.game.playNextRound();
    T.assertEqual( intentA.outcome, Intent.Outcome.Granted, "attack granted" );
    T.assertEqual( unitB.currentPlayer.id, g[0].id, "B converted to A's player" );
});

T.test( "Resolution — unit attacking enemy also attacked by third player: both denied", function() {
    let t = createTestGame( 5, Map.Shape.Hexagon, Map.DegreesOfFreedom.Six, 3 );
    let g = t.gamers;
    // Target: A (g1) at center, attackers: B (g2) and C (g3) adjacent
    let unitA = placeUnit( t.game, g[0], 0, 0 );
    let unitB = placeUnit( t.game, g[1], 0, 1 );
    let unitC = placeUnit( t.game, g[2], 1, 0 );
    unitA.setHoldIntent();
    unitB.setTargetIntent( t.game.map.getCell( 0, 0 ) ); // B attacks A
    unitC.setTargetIntent( t.game.map.getCell( 0, 0 ) ); // C attacks A
    let intentB = unitB.currentIntent;
    let intentC = unitC.currentIntent;
    t.game.playNextRound();
    T.assertEqual( intentB.outcome, Intent.Outcome.Denied, "B attack denied" );
    T.assertEqual( intentC.outcome, Intent.Outcome.Denied, "C attack denied" );
    T.assertEqual( unitA.currentPlayer.id, g[0].id, "A not converted" );
});

T.test( "Resolution — defending a friendly unit blocks attacker", function() {
    let t = createTestGame( 5, Map.Shape.Hexagon, Map.DegreesOfFreedom.Six, 3 );
    let g = t.gamers;
    // A (g1) at center, B (g2) attacks A, C (g1) defends A
    let unitA = placeUnit( t.game, g[0],  0, 0 );
    let unitB = placeUnit( t.game, g[1],  0, 1 );
    let unitC = placeUnit( t.game, g[0], -1, 1 );
    unitA.setHoldIntent();
    unitB.setTargetIntent( t.game.map.getCell( 0, 0 ) ); // B attacks A
    unitC.setTargetIntent( t.game.map.getCell( 0, 0 ) ); // C defends A (same player)
    let intentB = unitB.currentIntent;
    let intentC = unitC.currentIntent;
    t.game.playNextRound();
    T.assertEqual( intentB.outcome, Intent.Outcome.Denied, "attacker B denied" );
    T.assertEqual( intentB.denyReason, Intent.DenyReason.ConversionBlock, "B denied by conversion block" );
    T.assertEqual( intentC.outcome, Intent.Outcome.Granted, "defender C granted" );
    T.assertEqual( unitA.currentPlayer.id, g[0].id, "A not converted" );
});

T.test( "The any-order principle — pushing the attackers does not change what a defence is worth", function() {
    // Two units attack a defended one, and some friends of theirs step into none, one, or both of them. Only a majority of attackers breaks the defence //
    [ true, false ].forEach( function( isMajorityEnough ) {
        [ [], [ 0 ], [ 1 ], [ 0, 1 ] ].forEach( function( pushedIndexes ) {
            let t = createTestGame( 5, Map.Shape.Hexagon, Map.DegreesOfFreedom.Six, 2, { majority: isMajorityEnough } );
            let g = t.gamers;
            let target = placeUnit( t.game, g[1], 0, 0 );
            let defender = placeUnit( t.game, g[1], 1, 0 );
            let attackers = [ placeUnit( t.game, g[0], -1, 0 ), placeUnit( t.game, g[0], 0, -1 ) ];
            let friends = [ placeUnit( t.game, g[0], -2, 0 ), placeUnit( t.game, g[0], 0, -2 ) ];
            [ defender, ...attackers ].forEach( function( unit ) { unit.setTargetIntent( target.currentCell ); } );
            pushedIndexes.forEach( function( index ) { friends[ index ].setTargetIntent( attackers[ index ].currentCell ); } );
            t.game.playNextRound();
            let intents = t.game.lastRound.intents;
            let name = "majority " + isMajorityEnough + ", " + pushedIndexes.length + " pushed: ";
            T.assertEqual( target.currentPlayer.id, g[ isMajorityEnough ? 0 : 1 ].id, name + "the owner of the target" );
            T.assertEqual( intents[ defender.id ].outcome, isMajorityEnough ? Intent.Outcome.Denied : Intent.Outcome.Granted, name + "the defence" );
            attackers.forEach( function( attacker ) { T.assertEqual( intents[ attacker.id ].outcome, isMajorityEnough ? Intent.Outcome.Granted : Intent.Outcome.Denied, name + "the attacks" ); } );
        } );
    } );
});

T.test( "The any-order principle — how many attackers are enough", function() {
    // For each case: units of the first player that attack, defenders, units of the third player that attack, then if the target is captured with and without the majority //
    [ [ 1, 0, 0, true, true ], [ 3, 0, 0, true, true ], [ 1, 1, 0, false, false ], [ 2, 1, 0, true, false ], [ 2, 2, 0, false, false ], [ 3, 2, 0, true, false ],
      [ 1, 0, 1, false, false ], [ 2, 0, 1, true, false ], [ 2, 1, 1, false, false ], [ 3, 1, 1, true, false ], [ 4, 1, 1, true, false ] ].forEach( function( [ attacks, defences, rivalAttacks, ...expected ] ) {
        [ true, false ].forEach( function( isMajorityEnough, index ) {
            let { game, gamers } = createTestGame( 5, Map.Shape.Hexagon, Map.DegreesOfFreedom.Six, 3, { majority: isMajorityEnough } );
            let target = placeUnit( game, gamers[ 1 ], 0, 0 );
            let seats = [ ...Array( attacks ).fill( 0 ), ...Array( defences ).fill( 1 ), ...Array( rivalAttacks ).fill( 2 ) ];
            let cells = target.currentCell.getAdjacentCells();
            seats.forEach( function( seat, position ) { placeUnit( game, gamers[ seat ], cells[ position ].x, cells[ position ].y ).setTargetIntent( target.currentCell ); } );
            game.playNextRound();
            T.assertEqual( target.currentPlayer === gamers[ 0 ], expected[ index ], attacks + " against " + defences + " and " + rivalAttacks + ", majority " + isMajorityEnough );
        } );
    } );
});

T.test( "The any-order principle — many units of the same player capture together", function() {
    let t = createTestGame();
    let g = t.gamers;
    let target = placeUnit( t.game, g[1], 0, 0 );
    let attackers = [ placeUnit( t.game, g[0], -1, 0 ), placeUnit( t.game, g[0], 0, -1 ) ];
    attackers.forEach( function( unit ) { unit.setTargetIntent( target.currentCell ); } );
    t.game.playNextRound();
    T.assertEqual( target.currentPlayer.id, g[0].id, "the target is captured" );
    attackers.forEach( function( attacker ) { T.assertEqual( t.game.lastRound.intents[ attacker.id ].outcome, Intent.Outcome.Granted, "each attack is granted" ); } );
});

T.test( "The any-order principle — crowded random rounds", function() {
    // In each round, compare who has been captured with what the principle says, by trying literally all the orders. It does not matter how the rules get there //
    function getOrders( list ) {
        return list.length < 2 ? [ list ] : list.flatMap( function( first, index ) { return getOrders( list.filter( function( item, i ) { return i !== index; } ) ).map( function( others ) { return [ first, ...others ]; } ); } );
    }
    let numbersOfCaptures = [ true, false ].map( function( isMajorityEnough ) {
        let mistakesNumber = 0, capturesNumber = 0;
        for ( let seed = 1; seed <= 150; ++seed ) {
            let gamers = [ "A", "B", "C" ].map( function( name ) { return new Gamer( name, Gamer.Type.Passive ); } );
            let game = new Game( gamers, new Map( 4 ), Game.Pattern.Empty, seed, gameRules, 1, { majority: isMajorityEnough } );
            Object.values( game.map.cells ).forEach( function( cell ) {
                if ( !cell.currentUnit && game.rng.next() < 0.7 ) placeUnit( game, gamers[ Math.floor( game.rng.next()*3 ) ], cell.x, cell.y );
            } );
            game.playNextRound();
            for ( let i = 0; i < 6; ++i ) {
                let units = Object.values( game.units );
                let previous = {};
                units.forEach( function( unit ) {
                    previous[ unit.id ] = { cell: unit.currentCell, player: unit.currentPlayer };
                    let cells = unit.getSelectableCells();
                    let occupiedCells = cells.filter( function( cell ) { return cell.currentUnit && cell.currentUnit !== unit; } );
                    if ( occupiedCells.length > 0 && game.rng.next() < 0.5 ) cells = occupiedCells; else if ( game.rng.next() < 0.5 ) cells = [ unit.currentCell ];
                    unit.setTargetIntent( cells[ Math.floor( game.rng.next()*cells.length ) ] );
                } );
                game.playNextRound();
                let { intents, conversions } = game.lastRound;
                for ( let unit of units ) {
                    let { cell, player } = previous[ unit.id ];
                    if ( unit.currentCell !== cell ) continue; // it has left in time //
                    let contestants = units.filter( function( other ) { return other !== unit && intents[ other.id ].step.nextCell === cell && !conversions[ other.id ] && intents[ other.id ].denyReason !== Intent.DenyReason.CircularLoop; } );
                    let results = contestants.length === 0 ? [] : getOrders( contestants ).map( function( order ) { return previous[ order[ 0 ].id ].player; } ); // first come, first served //
                    let expectedPlayer = gamers.find( function( gamer ) {
                        let number = results.filter( function( result ) { return result === gamer; } ).length;
                        return isMajorityEnough ? number > results.length - number : number > 0 && number === results.length;
                    } ) || player;
                    if ( unit.currentPlayer !== expectedPlayer ) ++mistakesNumber;
                    if ( unit.currentPlayer !== player ) ++capturesNumber;
                }
            }
        }
        T.assertEqual( mistakesNumber, 0, "majority " + isMajorityEnough + ": whoever holds a cell is what the orders say" );
        return capturesNumber;
    } );
    T.assert( numbersOfCaptures[ 1 ] > 500, "many units were captured" );
    T.assert( numbersOfCaptures[ 0 ] > numbersOfCaptures[ 1 ], "with the majority the captures are more" );
});

T.test( "Facing — which cells are in front, and how much a unit turns", function() {
    // The unit looks at the first adjacent cell. For each setting: where it looks after wanting each of the six cells, and if it has gone there //
    [ { front: 6, turn: 3, looks: null, steps: [ 1, 1, 1, 1, 1, 1 ] },
      { front: 5, turn: 3, looks: [ 0, 1, 2, 3, 4, 5 ], steps: [ 1, 1, 1, 0, 1, 1 ] },
      { front: 5, turn: 1, looks: [ 0, 1, 2, 1, 4, 5 ], steps: [ 1, 1, 1, 0, 1, 1 ] },
      { front: 3, turn: 3, looks: [ 0, 1, 2, 3, 4, 5 ], steps: [ 1, 1, 0, 0, 0, 1 ] },
      { front: 3, turn: 1, looks: [ 0, 1, 1, 1, 5, 5 ], steps: [ 1, 1, 0, 0, 0, 1 ] },
      { front: 1, turn: 2, looks: [ 0, 1, 2, 2, 4, 5 ], steps: [ 1, 0, 0, 0, 0, 0 ] } ].forEach( function( { front, turn, looks, steps } ) {
        steps.forEach( function( isStepping, wantedIndex ) {
            let { game, gamers } = createTestGame( 5, Map.Shape.Hexagon, Map.DegreesOfFreedom.Six, 2, { front: front, turn: turn } );
            let unit = placeUnit( game, gamers[ 0 ], 0, 0 );
            unit.direction = looks ? orderedDirValues[ 0 ] : null;
            let cell = unit.currentCell, wantedCell = cell.getAdjacentCells()[ wantedIndex ];
            unit.setTargetIntent( wantedCell );
            game.playNextRound();
            let name = "front " + front + ", turn " + turn + ", cell " + wantedIndex + ": ";
            T.assertEqual( unit.currentCell === wantedCell, !!isStepping, name + "it steps" );
            T.assertEqual( unit.direction, looks ? orderedDirValues[ looks[ wantedIndex ] ] : null, name + "it looks" );
            T.assertEqual( game.lastRound.intents[ unit.id ].denyReason, isStepping ? undefined : Intent.DenyReason.Turning, name + "the reason" );
        } );
    } );
});

T.test( "Facing — the first direction is free, and whoever is turning has no effect on the others", function() {
    let { game, gamers } = createTestGame( 5, Map.Shape.Hexagon, Map.DegreesOfFreedom.Six, 2, { front: 3 } );
    let target = placeUnit( game, gamers[ 1 ], 0, 0 );
    let [ first, second, , fourth ] = target.currentCell.getAdjacentCells();
    let attacker = placeUnit( game, gamers[ 0 ], first.x, first.y );
    let defender = placeUnit( game, gamers[ 1 ], fourth.x, fourth.y );
    defender.direction = orderedDirValues[ 3 ]; // it looks away //
    [ attacker, defender ].forEach( function( unit ) { unit.setTargetIntent( target.currentCell ); } );
    game.playNextRound();
    T.assertEqual( target.currentPlayer.id, gamers[ 0 ].id, "a defender that must turn does not defend" );
    T.assertEqual( attacker.direction, orderedDirValues[ 3 ], "the attacker looks at its target" );

    // Two units want the same free cell, but one of them must turn //
    let loser = placeUnit( game, gamers[ 1 ], ...second.getAdjacentCells()[ 1 ].id.split( "," ).map( Number ) );
    loser.direction = orderedDirValues[ 1 ];
    attacker.direction = null;
    [ attacker, loser ].forEach( function( unit ) { unit.setTargetIntent( second ); } );
    game.playNextRound();
    T.assertEqual( attacker.currentCell.id, second.id, "nobody else wants the cell" );
    T.assertEqual( loser.direction, orderedDirValues[ 4 ], "the other one has turned" );
});

T.test( "Facing — a captured unit keeps its direction, and a circle needs units that look at each other", function() {
    let { game, gamers } = createTestGame( 5, Map.Shape.Hexagon, Map.DegreesOfFreedom.Six, 2, { front: 1 } );
    let units = [ placeUnit( game, gamers[ 0 ], 0, 0 ), placeUnit( game, gamers[ 1 ], ...game.map.getCell( 0, 0 ).getAdjacentCells()[ 1 ].id.split( "," ).map( Number ) ) ];
    units[ 0 ].direction = orderedDirValues[ 1 ];
    units[ 1 ].direction = orderedDirValues[ 0 ];
    units.forEach( function( unit, index ) { unit.setTargetIntent( units[ 1 - index ].currentCell ); } );
    game.playNextRound();
    T.assertEqual( units[ 1 ].currentPlayer.id, gamers[ 0 ].id, "attacked from a side, it could not attack back" );
    T.assertEqual( units[ 1 ].direction, orderedDirValues[ 4 ], "but it has turned" );
});

T.test( "Facing — the players know the direction of the units in sight only", function() {
    [ false, true ].forEach( function( isMirrored ) {
        let controller = new ServerController( function() {} );
        let settings = new GameSettings().getCopyWith( { players: "External,External", length: "6", front: "3", seed: "4" } );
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
                    let coords = globalToLocal( ...unit.currentCell.getAdjacentCells()[ orderedDirValues.indexOf( unit.direction ) ].id.split( "," ).map( Number ), player, game.map.length, game.map.shape );
                    let expected = new Map( game.map.length, getLocalShape( game.map.shape, player ) ).getCell( record.x, record.y );
                    T.assertEqual( new Step( expected, expected.parentMap.getCell( ...coords ) ).direction, record.direction, "the direction is the one seen by the player" );
                } );
                turnedNumber += result.events.filter( function( event ) { return event.eventType === GameEvent.Type.Turned; } ).length;
            } );
        }
        T.assert( turnedNumber > 10, "some units have turned" );
        let records = controller.buildUnitRecords();
        T.assertDeepEqual( records.map( function( record ) { return record.direction; } ), Object.values( game.units ).map( function( unit ) { return unit.direction; } ), "the recording has the directions" );

        // A game can start from there //
        let copy = new ServerController( function() {} );
        copy.startGame( { ...settings.getGameConfig(), position: JSON.parse( JSON.stringify( controller.buildHeaderRecord() ) ) } );
        T.assertDeepEqual( copy.buildUnitRecords().map( function( record ) { return record.direction; } ), records.map( function( record ) { return record.direction; } ), "and another game can start from them" );
    } );
});

T.test( "Facing — a blind unit that turns discovers nothing", function() {
    let gamers = [ new Gamer( "A" ), new Gamer( "B" ) ];
    let game = new Game( gamers, new Map( 5 ), Game.Pattern.Empty, 1, getRulesWithSight( function() { return 0; } ), 1, { front: 3 } );
    let unit = placeUnit( game, gamers[ 0 ], 0, 0 ), hidden = placeUnit( game, gamers[ 1 ], ...game.map.getCell( 0, 0 ).getAdjacentCells()[ 3 ].id.split( "," ).map( Number ) );
    unit.direction = orderedDirValues[ 0 ];
    unit.setTargetIntent( hidden.currentCell );
    game.playNextRound();
    T.assertEqual( unit.revealedCells.length, 0, "it has not touched anybody" );
    T.assertEqual( hidden.currentPlayer.id, gamers[ 1 ].id, "nobody was captured" );
});

T.test( "Resolution — cascading movements", function() {
    let t = createTestGame();
    let g = t.gamers;
    // B at (0,0), A at (1,0), empty at (2,0)
    // A moves to (2,0), B moves to (1,0) [A's old cell]
    let unitB = placeUnit( t.game, g[0], 0, 0 );
    let unitA = placeUnit( t.game, g[0], 1, 0 );
    let cellA_old = t.game.map.getCell( 1, 0 );
    let cellA_new = t.game.map.getCell( 2, 0 );
    unitA.setTargetIntent( cellA_new );
    unitB.setTargetIntent( cellA_old );
    let intentA = unitA.currentIntent;
    let intentB = unitB.currentIntent;
    t.game.playNextRound();
    T.assertEqual( intentA.outcome, Intent.Outcome.Granted, "A move granted" );
    T.assertEqual( intentB.outcome, Intent.Outcome.Granted, "B cascading move granted" );
    T.assertEqual( unitA.currentCell.id, cellA_new.id, "A at new cell" );
    T.assertEqual( unitB.currentCell.id, cellA_old.id, "B at A's old cell" );
});

T.test( "Resolution — movement into a hole: denied", function() {
    // Use DoF=4 which makes (0,0), (2,0), (0,2), etc. into holes
    let t = createTestGame( 5, Map.Shape.Hexagon, Map.DegreesOfFreedom.Four );
    let g = t.gamers;
    let holeCell = t.game.map.getCell( 0, 0 );
    T.assert( holeCell.isHole, "precondition: (0,0) is a hole with DoF=4" );
    // Place unit adjacent to hole
    let unitA = placeUnit( t.game, g[0], 1, 0 );
    // Intent constructor routes around holes via getClosestSelectableCell,
    // so the step.nextCell should NOT be the hole
    unitA.setTargetIntent( holeCell );
    let intent = unitA.currentIntent;
    T.assert( !intent.step.nextCell.isHole,
        "Intent routing avoids hole — step targets (" + intent.step.nextCell.x + "," + intent.step.nextCell.y + ")" );
});

T.test( "Resolution — movement into hole denied at resolution level", function() {
    // Force-test the safety check in satisfyMoveIntents by manipulating step.nextCell directly
    let t = createTestGame( 5, Map.Shape.Hexagon, Map.DegreesOfFreedom.Four );
    let g = t.gamers;
    let holeCell = t.game.map.getCell( 0, 0 );
    let unitA = placeUnit( t.game, g[0], 1, 0 );
    unitA.setTargetIntent( t.game.map.getCell( 1, 1 ) ); // any valid target
    let intent = unitA.currentIntent;
    // Override step to point at hole (bypassing normal routing)
    intent.step.nextCell = holeCell;
    t.game.playNextRound();
    T.assertEqual( intent.outcome, Intent.Outcome.Denied, "forced hole move denied" );
    T.assertEqual( intent.denyReason, Intent.DenyReason.MovementHole, "denied for hole" );
});

// GAME MECHANICS TESTS //

T.test( "Visibility — getVisibleCellsMap returns correct cells", function() {
    let t = createTestGame();
    let g = t.gamers;
    let unitA = placeUnit( t.game, g[0], 0, 0 );
    let visible = g[0].getVisibleCellsMap();
    // Visibility = distance-1 neighbors + distance-2 neighbors (excluding holes)
    // At center of hex map with DoF=6, unit sees 6 + 12 = 18 cells
    let count = Object.keys( visible ).length;
    T.assertEqual( count, 19, "unit at center sees 19 cells (self + ring-1 + ring-2)" );
    // The unit's own cell IS in visible map (reachable as neighbor-of-neighbor)
    T.assert( visible[ unitA.currentCell.id ], "own cell is in visible map" );
    // All adjacent cells should be visible
    unitA.currentCell.getAdjacentCells().forEach( function( adj ) {
        T.assert( visible[ adj.id ], "adjacent cell (" + adj.x + "," + adj.y + ") is visible" );
    });
});

T.test( "Visibility — holes excluded from visible cells", function() {
    let t = createTestGame( 5, Map.Shape.Hexagon, Map.DegreesOfFreedom.Four );
    let g = t.gamers;
    placeUnit( t.game, g[0], 1, 0 );
    let visible = g[0].getVisibleCellsMap();
    for ( let cellId in visible ) {
        let cell = visible[ cellId ];
        T.assert( !cell.isHole, "visible cell " + cellId + " is not a hole" );
    }
});

T.test( "Game over — player with zero units is defeated", function() {
    let t = createTestGame();
    let g = t.gamers;
    let unitA = placeUnit( t.game, g[0], 0, 0 );
    let unitB = placeUnit( t.game, g[1], 1, 0 );
    // A attacks B → B converts to g[0]
    unitA.setTargetIntent( t.game.map.getCell( 1, 0 ) );
    unitB.setHoldIntent();
    t.game.playNextRound();
    T.assertEqual( g[1].status, Gamer.Status.Defeated, "g2 defeated (0 units)" );
});

T.test( "Game over — player with all units is victorious", function() {
    let t = createTestGame();
    let g = t.gamers;
    let unitA = placeUnit( t.game, g[0], 0, 0 );
    let unitB = placeUnit( t.game, g[1], 1, 0 );
    unitA.setTargetIntent( t.game.map.getCell( 1, 0 ) );
    unitB.setHoldIntent();
    t.game.playNextRound();
    T.assertEqual( g[0].status, Gamer.Status.Victorious, "g1 victorious (all units)" );
    T.assertEqual( t.game.status, Game.Status.Over, "game is over" );
});

T.test( "Visibility — getVisibleCellsMap is the union of all units' visibility", function() {
    let t = createTestGame();
    let g = t.gamers;
    let unitA = placeUnit( t.game, g[0], 0, 0 );
    let unitB = placeUnit( t.game, g[0], 3, 0 );
    let playerVisible = g[0].getVisibleCellsMap();
    // Player visibility should contain both units' visible cells
    unitA.currentCell.getVisibleCells( 2 ).forEach( function( cell ) {
        T.assert( playerVisible[ cell.id ], "player sees cell from unit A: " + cell.id );
    } );
    unitB.currentCell.getVisibleCells( 2 ).forEach( function( cell ) {
        T.assert( playerVisible[ cell.id ], "player sees cell from unit B: " + cell.id );
    } );
});

// ADDITIONAL EDGE CASES //

T.test( "Cell.distanceFrom — across rhombus torus boundary", function() {
    let map = new Map( 4, Map.Shape.Rhombus );
    let cellA = map.getCell( 3, 0 );
    let cellB = map.getCell( -3, 0 );
    let dist = cellA.distanceFrom( cellB );
    // On a rhombus torus with diameter 7, opposite points wrap around
    T.assert( dist <= map.diameter, "distance within bounds on rhombus torus" );
    T.assert( dist > 0, "distance is positive" );
});

T.test( "Cell.getAdjacentCells — at rhombus edge wraps correctly", function() {
    let map = new Map( 4, Map.Shape.Rhombus );
    // Use an interior cell near the edge; with length=4 (diameter=7), cell (2,0) is interior
    let cell = map.getCell( 2, 0 );
    let adj = cell.getAdjacentCells();
    T.assertEqual( adj.length, 6, "cell on rhombus has 6 neighbors" );
    // All neighbors should map back to canonical positions
    adj.forEach( function( neighbor, i ) {
        let canonical = map.getCanonicalCoords( neighbor.x, neighbor.y );
        T.assertEqual( neighbor.x, canonical[0],
            "rhombus neighbor " + i + " x at (" + neighbor.x + "," + neighbor.y + ") is canonical" );
        T.assertEqual( neighbor.y, canonical[1],
            "rhombus neighbor " + i + " y at (" + neighbor.x + "," + neighbor.y + ") is canonical" );
    });
});

T.test( "Resolution — 3-way circular loop denied", function() {
    let t = createTestGame( 5, Map.Shape.Hexagon, Map.DegreesOfFreedom.Six, 3 );
    let g = t.gamers;
    // A→B→C→A circular chain
    let unitA = placeUnit( t.game, g[0], 0, 0 );
    let unitB = placeUnit( t.game, g[1], 1, 0 );
    let unitC = placeUnit( t.game, g[2], 1, -1 );
    unitA.setTargetIntent( t.game.map.getCell( 1,  0 ) ); // A→B
    unitB.setTargetIntent( t.game.map.getCell( 1, -1 ) ); // B→C
    unitC.setTargetIntent( t.game.map.getCell( 0,  0 ) ); // C→A
    let iA = unitA.currentIntent, iB = unitB.currentIntent, iC = unitC.currentIntent;
    t.game.playNextRound();
    T.assertEqual( iA.outcome, Intent.Outcome.Denied, "A denied in 3-cycle" );
    T.assertEqual( iB.outcome, Intent.Outcome.Denied, "B denied in 3-cycle" );
    T.assertEqual( iC.outcome, Intent.Outcome.Denied, "C denied in 3-cycle" );
});

T.test( "Multiple rounds — units survive multiple rounds", function() {
    let t = createTestGame();
    let g = t.gamers;
    let unitA = placeUnit( t.game, g[0], 0, 0 );
    let unitB = placeUnit( t.game, g[1], 3, 0 );
    // Run 5 rounds (Passive gamers just hold)
    for ( let i = 0; i < 5; ++i ) {
        // First round: set hold intents (since round 0 doesn't auto-set)
        if ( i === 0 ) {
            unitA.setHoldIntent();
            unitB.setHoldIntent();
        }
        t.game.playNextRound();
    }
    T.assertEqual( t.game.roundCounter, 5, "5 rounds elapsed" );
    T.assertEqual( g[0].getTotalUnits(), 1, "g1 still has 1 unit" );
    T.assertEqual( g[1].getTotalUnits(), 1, "g2 still has 1 unit" );
});

// COORDINATE TRANSLATION TESTS //

T.test( "globalToLocal / localToGlobal — round-trip identity (hexagon)", function() {
    let length = 5, shape = MapShape.Hexagon;
    let originX = 2, originY = 0, rotation = 0;
    // Test several points
    let points = [ [0,0], [1,1], [-2,3], [3,-1], [-1,-1] ];
    points.forEach( function( pt ) {
        let local = globalToLocal( pt[0], pt[1], { originX, originY, rotation }, length, shape );
        let back  = localToGlobal( local[0], local[1], { originX, originY, rotation }, length, shape );
        let canonical = getCanonicalCoords( pt[0], pt[1], length, shape );
        T.assertArrayEqual( back, canonical,
            "round-trip identity for (" + pt[0] + "," + pt[1] + ") with origin (2,0) rot=0" );
    });
});

T.test( "globalToLocal / localToGlobal — round-trip with rotation (hexagon)", function() {
    let length = 5, shape = MapShape.Hexagon;
    let originX = 2, originY = 0, rotation = 2;
    let points = [ [0,0], [2,0], [-1,2], [3,-2] ];
    points.forEach( function( pt ) {
        let local = globalToLocal( pt[0], pt[1], { originX, originY, rotation }, length, shape );
        let back  = localToGlobal( local[0], local[1], { originX, originY, rotation }, length, shape );
        let canonical = getCanonicalCoords( pt[0], pt[1], length, shape );
        T.assertArrayEqual( back, canonical,
            "round-trip with rot=2 for (" + pt[0] + "," + pt[1] + ")" );
    });
});

T.test( "globalToLocal — origin maps to (0,0)", function() {
    let length = 5, shape = MapShape.Hexagon;
    let originX = 2, originY = 0, rotation = 3;
    let local = globalToLocal( originX, originY, { originX, originY, rotation }, length, shape );
    T.assertArrayEqual( local, [0, 0], "origin maps to (0,0)" );
});

T.test( "globalToLocal — two players see different coords for same cell", function() {
    let length = 5, shape = MapShape.Hexagon;
    // Player 0: origin (2,0), rotation 0
    // Player 1: origin (-2,2), rotation 2
    let local0 = globalToLocal( 1, 1, { originX: 2, originY: 0, rotation: 0 }, length, shape );
    let local1 = globalToLocal( 1, 1, { originX: -2, originY: 2, rotation: 2 }, length, shape );
    T.assert( local0[0] !== local1[0] || local0[1] !== local1[1],
        "different local coords: p0=(" + local0 + ") p1=(" + local1 + ")" );
});

T.test( "globalToLocal / localToGlobal — round-trip with rhombus", function() {
    let length = 4, shape = MapShape.Rhombus;
    let originX = 1, originY = 1, rotation = 3;
    let points = [ [0,0], [2,1], [-1,-1], [1,1] ];
    points.forEach( function( pt ) {
        let local = globalToLocal( pt[0], pt[1], { originX, originY, rotation }, length, shape );
        let back  = localToGlobal( local[0], local[1], { originX, originY, rotation }, length, shape );
        let canonical = getCanonicalCoords( pt[0], pt[1], length, shape );
        T.assertArrayEqual( back, canonical,
            "rhombus round-trip rot=3 for (" + pt[0] + "," + pt[1] + ")" );
    });
});

T.test( "globalToLocal — toroidal wrapping under translation", function() {
    let length = 3, shape = MapShape.Hexagon;
    // With length 3, diameter 5. Origin at (2,0), which is at the edge.
    // Cell (-2,2) on the opposite side should wrap to a nearby local coordinate.
    let local = globalToLocal( -2, 2, { originX: 2, originY: 0, rotation: 0 }, length, shape );
    // The local distance should be small (wrapping, not going the long way)
    let dist = Math.max( Math.abs(local[0]), Math.abs(local[1]), Math.abs(local[0]+local[1]) );
    T.assert( dist <= length - 1,
        "wrapped local coords (" + local + ") within map radius, dist=" + dist );
});

T.test( "Mirrored view — adjacent cells are still adjacent, across the edges of the map too", function() {
    [ MapShape.Hexagon, MapShape.Rhombus, MapShape.Square ].forEach( function( shape ) {
        let length = 4;
        let frame = { originX: 2, originY: 1, rotation: 1, isMirrored: true };
        let localShape = getLocalShape( shape, frame );
        let errors = 0;
        let localCellIds = {};
        let map = new Map( length, shape, MapDegreesOfFreedom.Six );
        for ( let cellId in map.cells ) {
            let cell = map.cells[ cellId ];
            let local = globalToLocal( cell.x, cell.y, frame, length, shape );
            localCellIds[ local.toString() ] = true;
            if ( localToGlobal( local[0], local[1], frame, length, shape ).toString() !== cellId ) ++errors;

            // Make one step in each direction, both on the map and in the mirrored view //
            orderedDirections.forEach( function( direction ) {
                let increment = directionIncrements[ direction ];
                let localIncrement = directionIncrements[ globalToLocalDirection( direction, frame ) ];
                let expected = globalToLocal( cell.x + increment[0], cell.y + increment[1], frame, length, shape );
                let actual = getCanonicalCoords( local[0] + localIncrement[0], local[1] + localIncrement[1], length, localShape );
                if ( actual.toString() !== expected.toString() ) ++errors;
            } );
        }
        T.assertEqual( errors, 0, "the mirrored view of the " + shape + " is consistent" );
        T.assertEqual( Object.keys( localCellIds ).length, Object.keys( map.cells ).length, "no cell is lost" );
    } );
} );

T.test( "Mirrored view — an hexagon is not the same as its mirror image, but a rhombus is", function() {
    let frame = { originX: 0, originY: 0, rotation: 0, isMirrored: true };
    T.assertEqual( getLocalShape( MapShape.Hexagon, frame ), MapShape.MirroredHexagon, "the hexagon changes" );
    T.assertEqual( getLocalShape( MapShape.Rhombus, frame ), MapShape.Rhombus, "the rhombus does not change" );
    T.assert( getCanonicalCoords( 5, 0, 5, MapShape.Hexagon ).toString() !== getCanonicalCoords( 5, 0, 5, MapShape.MirroredHexagon ).toString(), "the edges are joined in a different way" );
} );

T.test( "Mirrored view — clockwise becomes anti-clockwise", function() {
    let frame = { originX: 0, originY: 0, rotation: 0, isMirrored: true };
    orderedDirections.forEach( function( direction ) {
        T.assertEqual( globalToLocalDirection( rotateDirection( direction, 1 ), frame ), rotateDirection( globalToLocalDirection( direction, frame ), -1 ), "after " + direction );
    } );
} );

T.test( "rotateDirection — basic rotations", function() {
    T.assertEqual( rotateDirection( "north-east", 0 ), "north-east", "0 rotation" );
    T.assertEqual( rotateDirection( "north-east", 1 ), "east", "1 CW" );
    T.assertEqual( rotateDirection( "north-east", 2 ), "south-east", "2 CW" );
    T.assertEqual( rotateDirection( "north-east", 3 ), "south-west", "3 CW (180°)" );
    T.assertEqual( rotateDirection( "east", -1 ), "north-east", "-1 = CCW" );
    T.assertEqual( rotateDirection( "north", 2 ), "north", "hold direction unchanged" );
});

T.test( "rotateDirection — full cycle", function() {
    let dir = "east";
    for ( let i = 0; i < 6; ++i ) {
        dir = rotateDirection( dir, 1 );
    }
    T.assertEqual( dir, "east", "6 rotations = identity" );
});

T.test( "Gamer origin and rotation set by Game.addNewPlayer (hexagon)", function() {
    Gamer.counter = 0;
    let gamers = [
        new Gamer( "G1", Gamer.Type.Passive ),
        new Gamer( "G2", Gamer.Type.Passive ),
        new Gamer( "G3", Gamer.Type.Passive )
    ];
    let map = new Map( 5, Map.Shape.Hexagon );
    let game = new Game( gamers, map, Game.Pattern.Empty );
    T.assertEqual( gamers[0].rotation, 0, "player 0 rotation = 0" );
    T.assertEqual( gamers[1].rotation, 2, "player 1 rotation = 2" );
    T.assertEqual( gamers[2].rotation, 4, "player 2 rotation = 4" );
    // Each player's origin should be their starting cell
    T.assertEqual( gamers[0].originX, map.getStartingCells()[0].x, "p0 originX matches startingCell" );
    T.assertEqual( gamers[0].originY, map.getStartingCells()[0].y, "p0 originY matches startingCell" );
});

// SERVER CONTROLLER TESTS //

// Captures the messages sent by the ServerController //
let capturedMessages = [];
function captureMessage( message ) {
    capturedMessages.push( message );
}

function resetCapturedMessages() {
    capturedMessages = [];
}

function createTestController() {
    resetCapturedMessages();
    Gamer.counter = 0;
    let ctrl = new ServerController( captureMessage );
    ctrl.startGame({
        players: [
            { name: "Human", type: Gamer.Type.Human },
            { name: "Bot",   type: Gamer.Type.Passive }
        ],
        mapConfig: { length: 5, shape: Map.Shape.Hexagon, degreesOfFreedom: Map.DegreesOfFreedom.Six },
        resourcePattern: Game.Pattern.Empty,
        cheats: {}
    });
    return ctrl;
}

T.test( "ServerController — the players receive the initial state", function() {
    let ctrl = createTestController();
    T.assertEqual( capturedMessages.length, 1, "one message sent" );
    let msg = capturedMessages[0];
    T.assertEqual( msg.type, "GameInit", "message type is GameInit" );
    T.assert( msg.playerId !== null, "playerId is set" );
    T.assertEqual( msg.mapConfig.length, 5, "map length correct" );
    T.assertEqual( msg.mapConfig.shape, getLocalShape( Map.Shape.Hexagon, ctrl.game.players[ msg.playerId ] ), "map shape correct" );
    T.assert( msg.initialState !== null, "initialState present" );
    T.assertEqual( msg.initialState.type, "RoundResult", "initialState is a RoundResult" );
});

T.test( "ServerController — GameInit contains visible units", function() {
    let ctrl = createTestController();
    let msg = capturedMessages[0];
    let state = msg.initialState;
    T.assert( state.visibleUnits.length > 0, "at least one visible unit" );
    // Human player should see at least their own unit
    let friendlyUnits = state.visibleUnits.filter( function(u) { return u.isFriendly; } );
    T.assert( friendlyUnits.length > 0, "at least one friendly unit" );
    // Each unit has required fields
    let unit = state.visibleUnits[0];
    T.assert( unit.unitId !== undefined, "unit has unitId" );
    T.assert( typeof unit.x === "number", "unit has numeric x" );
    T.assert( typeof unit.y === "number", "unit has numeric y" );
    T.assert( typeof unit.isFriendly === "boolean", "unit has boolean isFriendly" );
    T.assert( unit.playerId === undefined, "the player ID of the owner is not disclosed" );
    T.assert( Object.values( Faction ).indexOf( unit.faction ) !== -1, "unit faction is a Faction value" );
    // The current (human) player must always see its own pieces as Faction.Self — the per-recipient swap
    // in buildRoundResult guarantees this invariant regardless of the player's seat.
    let ownUnits = state.visibleUnits.filter( function(u) { return u.isFriendly; } );
    ownUnits.forEach( function(u) {
        T.assertEqual( u.faction, Faction.Self, "friendly unit " + u.unitId + " belongs to its owner" );
    });
});

T.test( "ServerController — GameInit playerStats are correct", function() {
    let ctrl = createTestController();
    let state = capturedMessages[0].initialState;
    T.assert( state.playerStats.playerUnitCount > 0, "player has units" );
    T.assert( state.playerStats.totalUnitCount >= state.playerStats.playerUnitCount, "total >= player count" );
    T.assertEqual( state.playerStats.playerStatus, Gamer.Status.Playing, "player is playing" );
});

T.test( "ServerController — SubmitCommands produces RoundResult", function() {
    let ctrl = createTestController();
    let playerId = capturedMessages[0].playerId;
    resetCapturedMessages();

    // Submit empty commands (all the units of the player hold)
    ctrl.handleSubmitCommands({
        playerId: playerId,
        commands: []
    });

    T.assert( capturedMessages.length >= 1, "at least one message sent" );
    let roundResult = capturedMessages[0];
    T.assertEqual( roundResult.type, "RoundResult", "message is RoundResult" );
    T.assert( roundResult.roundNumber > 0, "round number advanced" );
    T.assert( roundResult.visibleUnits.length > 0, "has visible units" );
    T.assert( roundResult.events.length > 0, "has events" );
});

T.test( "ServerController — SubmitCommands with Move command", function() {
    let ctrl = createTestController();
    let playerId = capturedMessages[0].playerId;
    let state = capturedMessages[0].initialState;
    let friendlyUnit = state.visibleUnits.find( function(u) { return u.isFriendly; } );
    resetCapturedMessages();

    // Find an adjacent cell to move to
    let targetCell = ctrl.game.map.getCell( friendlyUnit.x, friendlyUnit.y ).getAdjacentCells()[0];

    ctrl.handleSubmitCommands({
        playerId: playerId,
        commands: [{
            unitId: friendlyUnit.unitId,
            commandType: "Move",
            targetX: targetCell.x,
            targetY: targetCell.y,
            directionX: null,
            directionY: null
        }]
    });

    T.assert( capturedMessages.length >= 1, "response sent" );
    let result = capturedMessages[0];
    T.assertEqual( result.type, "RoundResult", "got RoundResult" );
    // The unit should have an event
    let unitEvent = result.events.find( function(e) { return e.unitId === friendlyUnit.unitId; } );
    T.assert( unitEvent !== undefined, "event for commanded unit exists" );
});

T.test( "ServerController — SubmitCommands with Hold command", function() {
    let ctrl = createTestController();
    let playerId = capturedMessages[0].playerId;
    let state = capturedMessages[0].initialState;
    let friendlyUnit = state.visibleUnits.find( function(u) { return u.isFriendly; } );
    resetCapturedMessages();

    ctrl.handleSubmitCommands({
        playerId: playerId,
        commands: [{
            unitId: friendlyUnit.unitId,
            commandType: "Hold",
            targetX: null,
            targetY: null,
            directionX: null,
            directionY: null
        }]
    });

    let result = capturedMessages[0];
    let unitEvent = result.events.find( function(e) { return e.unitId === friendlyUnit.unitId; } );
    T.assert( unitEvent !== undefined, "event for held unit exists" );
    T.assertEqual( unitEvent.eventType, "Held", "event type is Held" );
});

T.test( "ServerController — multiple rounds advance correctly", function() {
    let ctrl = createTestController();
    let playerId = capturedMessages[0].playerId;

    for ( let i = 0; i < 3; ++i ) {
        resetCapturedMessages();
        ctrl.handleSubmitCommands({
            playerId: playerId,
            commands: []
        });
    }

    let result = capturedMessages[0];
    T.assertEqual( result.roundNumber, 4, "round number is 4 after 3 SubmitCommands (init was round 1)" );
});

T.test( "ServerController — RoundResult events have valid event types", function() {
    let ctrl = createTestController();
    let playerId = capturedMessages[0].playerId;
    resetCapturedMessages();

    ctrl.handleSubmitCommands({
        playerId: playerId,
        commands: []
    });

    let result = capturedMessages[0];
    let validTypes = Object.values( GameEvent.Type );
    result.events.forEach( function( event ) {
        T.assert( validTypes.indexOf( event.eventType ) !== -1,
            "event type '" + event.eventType + "' is valid for unit " + event.unitId );
        T.assert( typeof event.fromX === "number", "event has numeric fromX" );
        T.assert( typeof event.toX === "number", "event has numeric toX" );
        T.assert( event.direction !== undefined, "event has direction" );
    });
});

T.test( "ServerController — fog of war hides distant enemy units", function() {
    // Create a game with a large map and no resources, so enemies are far apart
    resetCapturedMessages();
    Gamer.counter = 0;
    let ctrl = new ServerController( captureMessage );
    ctrl.startGame({
        players: [
            { name: "Human", type: Gamer.Type.Human },
            { name: "Bot",   type: Gamer.Type.Passive }
        ],
        mapConfig: { length: 9, shape: Map.Shape.Hexagon, degreesOfFreedom: Map.DegreesOfFreedom.Six },
        resourcePattern: Game.Pattern.Empty,
        cheats: {}
    });

    let state = capturedMessages[0].initialState;
    // With length 9 and no resources, the two players start far apart
    // The human should NOT see the enemy unit
    let enemyUnits = state.visibleUnits.filter( function(u) { return !u.isFriendly; } );
    T.assertEqual( enemyUnits.length, 0, "enemy units hidden by fog of war on large map" );
});

T.test( "ServerController — NoFogOfWar cheat reveals all units", function() {
    resetCapturedMessages();
    Gamer.counter = 0;
    let ctrl = new ServerController( captureMessage );
    ctrl.startGame({
        players: [
            { name: "Human", type: Gamer.Type.Human },
            { name: "Bot",   type: Gamer.Type.Passive }
        ],
        mapConfig: { length: 9, shape: Map.Shape.Hexagon, degreesOfFreedom: Map.DegreesOfFreedom.Six },
        resourcePattern: Game.Pattern.Empty,
        cheats: { NoFogOfWar: true }
    });

    let state = capturedMessages[0].initialState;
    let enemyUnits = state.visibleUnits.filter( function(u) { return !u.isFriendly; } );
    T.assert( enemyUnits.length > 0, "enemy units visible with NoFogOfWar cheat" );
});

T.test( "ServerController — RoundResult uses local coordinates", function() {
    resetCapturedMessages();
    Gamer.counter = 0;
    let ctrl = new ServerController( captureMessage );
    ctrl.startGame({
        players: [
            { name: "Human", type: Gamer.Type.Human },
            { name: "Bot",   type: Gamer.Type.Passive }
        ],
        mapConfig: { length: 5, shape: MapShape.Hexagon, degreesOfFreedom: MapDegreesOfFreedom.Six },
        resourcePattern: Game.Pattern.Empty,
        cheats: {}
    });

    let msg = capturedMessages[0];
    let state = msg.initialState;
    // The human player's own unit should appear at local (0,0) since origin = starting cell
    let friendlyUnits = state.visibleUnits.filter( function(u) { return u.isFriendly; } );
    T.assert( friendlyUnits.length > 0, "at least one friendly unit" );
    let ownUnit = friendlyUnits[0];
    T.assertEqual( ownUnit.x, 0, "own unit at local x=0" );
    T.assertEqual( ownUnit.y, 0, "own unit at local y=0" );
});

// RECORDING TESTS //

function createFakeRecorder() { // Creates a recorder that remembers everything //
    return {
        lines: [],
        closedCount: 0,
        write: function( line ) { this.lines.push( line ); },
        close: function() { ++this.closedCount; }
    };
}

function createFakeArchive() { // Creates an archive that keeps the recordings in memory //
    let recorders = {};
    return {
        createRecorder: function( gameId ) { return recorders[ gameId ] = createFakeRecorder(); },
        getRecordings: function() { return Object.keys( recorders ).map( function( gameId ) { return { gameId: gameId, time: 0 }; } ); },
        read: function( gameId, onRead ) { onRead( Object.hasOwn( recorders, gameId ) ? recorders[ gameId ].lines.join( "\n" ) : null ); }
    };
}

T.test( "Recording — header written when the first round is played", function() {
    resetCapturedMessages();
    Gamer.counter = 0;
    let recorder = createFakeRecorder();
    let ctrl = new ServerController( captureMessage, recorder );
    ctrl.startGame({
        players: [
            { name: "Human", type: Gamer.Type.Human },
            { name: "Bot",   type: Gamer.Type.Passive }
        ],
        mapConfig: { length: 5, shape: MapShape.Hexagon, degreesOfFreedom: MapDegreesOfFreedom.Six },
        resourcePattern: Game.Pattern.Empty,
        cheats: {}
    });

    T.assertEqual( capturedMessages[0].isRecorded, true, "the player knows that the game is recorded" );
    T.assert( typeof ctrl.gameId === "string" && ctrl.gameId.length > 0, "gameId is a non-empty string" );
    T.assertEqual( recorder.lines.length, 0, "nothing is written until all the players are there" );
    let units = JSON.stringify( ctrl.buildUnitRecords() );
    ctrl.setPlayerName( "p1", "Alice" );
    ctrl.handleSubmitCommands( { playerId: "p1", commands: [ { unitId: ctrl.buildUnitRecords()[0].id, commandType: "March", directionX: 1, directionY: 0 } ] } );
    T.assertEqual( recorder.lines.length, 2, "one line for the header, and one for the round" );

    let header = JSON.parse( recorder.lines[0] );
    T.assertEqual( header.type, "header", "header record type" );
    T.assertEqual( header.version, 2, "header version" );
    T.assertEqual( header.gameId, ctrl.gameId, "header gameId matches controller" );
    T.assert( Array.isArray( header.players ), "header has players array" );
    T.assert( header.players.length >= 2, "header has at least 2 players" );
    T.assert( Array.isArray( header.units ), "header has units array" );
    T.assertEqual( JSON.stringify( header.units ), units, "header has the units at the start of the game" );
    T.assertEqual( header.players[0].name, "Alice", "header has the name chosen by the player" );
    T.assertEqual( header.config.length, 5, "header config length" );
    T.assertEqual( header.config.shape, "Hexagon", "header config shape" );

    // Verify player fields
    let p = header.players[0];
    T.assert( typeof p.id === "string", "player has id" );
    T.assert( typeof p.originX === "number", "player has originX" );
    T.assert( typeof p.originY === "number", "player has originY" );
    T.assert( typeof p.rotation === "number", "player has rotation" );

    // Verify unit fields
    let u = header.units[0];
    T.assert( typeof u.id === "string", "unit has id" );
    T.assert( typeof u.x === "number", "unit has x" );
    T.assert( typeof u.y === "number", "unit has y" );
    T.assert( typeof u.playerId === "string", "unit has playerId" );
});

T.test( "Recording — round record appended after each round", function() {
    resetCapturedMessages();
    Gamer.counter = 0;
    let recorder = createFakeRecorder();
    let ctrl = new ServerController( captureMessage, recorder );
    ctrl.startGame({
        players: [
            { name: "Human", type: Gamer.Type.Human },
            { name: "Bot",   type: Gamer.Type.Passive }
        ],
        mapConfig: { length: 5, shape: MapShape.Hexagon, degreesOfFreedom: MapDegreesOfFreedom.Six },
        resourcePattern: Game.Pattern.Empty,
        cheats: {}
    });

    let playerId = capturedMessages[0].playerId;
    resetCapturedMessages();

    // Play 3 rounds
    for ( let i = 0; i < 3; ++i ) {
        ctrl.handleSubmitCommands({ playerId: playerId, commands: [] });
    }

    // Header + 3 rounds = 4 lines
    T.assertEqual( recorder.lines.length, 4, "4 recording lines after 3 rounds" );

    let round1 = JSON.parse( recorder.lines[1] );
    T.assertEqual( round1.type, "round", "round record type" );
    T.assert( typeof round1.n === "number" && round1.n > 0, "round has number" );
    T.assert( Array.isArray( round1.units ), "round has units array" );
    T.assert( Array.isArray( round1.intents ), "round has intents array" );

    // Each round should have a complete unit snapshot
    let round2 = JSON.parse( recorder.lines[2] );
    T.assertEqual( round1.units.length, round2.units.length, "unit count consistent across rounds" );

    // Intents have required fields
    if ( round1.intents.length > 0 ) {
        let intent = round1.intents[0];
        T.assert( typeof intent.unitId === "string", "intent has unitId" );
        T.assert( typeof intent.action === "string", "intent has action" );
        T.assert( typeof intent.fromX === "number", "intent has fromX" );
        T.assert( typeof intent.toX === "number", "intent has toX" );
        T.assert( typeof intent.direction === "string", "intent has direction" );
        T.assert( typeof intent.outcome === "string", "intent has outcome" );
    }
});

T.test( "Recording — completed when the game is over, even if the host ends it", function() {
    let recorder = createFakeRecorder();
    let ctrl = new ServerController( captureMessage, recorder );
    ctrl.startGame( createTestSettings( 1 ) );
    ctrl.closeRecording();
    ctrl.closeRecording();
    T.assertEqual( recorder.closedCount, 1, "the recording is completed once only" );
    ctrl.handleSubmitCommands( { playerId: ctrl.remotePlayerIds[0], commands: [] } );
    T.assertEqual( recorder.lines.length, 1, "nothing is written afterwards" );
    resetCapturedMessages();
    new ServerController( captureMessage ).startGame( createTestSettings( 1 ) );
    T.assertEqual( capturedMessages[0].isRecorded, false, "a game is not recorded by default" );
});

T.test( "Recording — all coordinates are global (not local)", function() {
    resetCapturedMessages();
    Gamer.counter = 0;
    let recorder = createFakeRecorder();
    let ctrl = new ServerController( captureMessage, recorder );
    ctrl.startGame({
        players: [
            { name: "Human", type: Gamer.Type.Human },
            { name: "Bot",   type: Gamer.Type.Passive }
        ],
        mapConfig: { length: 5, shape: MapShape.Hexagon, degreesOfFreedom: MapDegreesOfFreedom.Six },
        resourcePattern: Game.Pattern.Empty,
        cheats: {}
    });
    ctrl.closeRecording();

    let header = JSON.parse( recorder.lines[0] );
    // The human player's origin should match one of the unit positions in the header
    let humanPlayer = header.players.find( function(p) { return p.type === "Human"; } );
    let humanUnit = header.units.find( function(u) { return u.playerId === humanPlayer.id; } );
    T.assert( humanUnit !== undefined, "found human player's unit in header" );
    // In global coords, the unit should be at the player's origin
    T.assertEqual( humanUnit.x, humanPlayer.originX, "unit x matches player originX (global)" );
    T.assertEqual( humanUnit.y, humanPlayer.originY, "unit y matches player originY (global)" );

    // Meanwhile, in the RoundResult (local coords), the same unit should be at (0,0)
    let localState = capturedMessages[0].initialState;
    let localUnit = localState.visibleUnits.find( function(u) { return u.isFriendly; } );
    T.assertEqual( localUnit.x, 0, "RoundResult has local x=0" );
    T.assertEqual( localUnit.y, 0, "RoundResult has local y=0" );
    // These should differ unless origin happens to be (0,0)
    if ( humanPlayer.originX !== 0 || humanPlayer.originY !== 0 ) {
        T.assert( humanUnit.x !== 0 || humanUnit.y !== 0, "recording global coords differ from local (0,0)" );
    }
});

// HEX BOARD TESTS (hexBoard.js) //

T.test( "Direction utilities — CW rotation cycles through 6 directions", function() {
    let dir = StepDirection.NorthEast;
    let seen = [ dir ];
    for ( let i = 0; i < 5; ++i ) {
        dir = rotateDirectionCW( dir );
        seen.push( dir );
    }
    T.assertEqual( seen.length, 6, "6 directions in cycle" );
    T.assertEqual( rotateDirectionCW( dir ), StepDirection.NorthEast, "full CW cycle returns to start" );

    // CCW is the reverse
    dir = StepDirection.NorthEast;
    for ( let i = 0; i < 6; ++i ) {
        dir = rotateDirectionCCW( dir );
    }
    T.assertEqual( dir, StepDirection.NorthEast, "full CCW cycle returns to start" );
});

T.test( "Direction utilities — CW and CCW are inverses", function() {
    orderedDirections.forEach( function( d ) {
        T.assertEqual( rotateDirectionCCW( rotateDirectionCW( d ) ), d, "CCW(CW(" + d + ")) = identity" );
        T.assertEqual( rotateDirectionCW( rotateDirectionCCW( d ) ), d, "CW(CCW(" + d + ")) = identity" );
    });
});

T.test( "Board — geometry matches Map for hexagon", function() {
    let board = new Board({ length: 5, shape: MapShape.Hexagon, diameter: 9, degreesOfFreedom: MapDegreesOfFreedom.Six });
    T.assertEqual( board.outerSquareLength, 11, "hexagon outerSquareLength = 2*5+1" );
    T.assertEqual( board.outerSquareHeight, 11, "hexagon outerSquareHeight = 2*5+1" );
    T.assertEqual( board.firstY, -5, "hexagon firstY = -length" );
    T.assert( board.isInternal( 0, 0 ), "origin is internal" );
    T.assert( board.isExternal( 10, 10 ), "far point is external" );
});

// KALEIDO PATTERN TESTS //

// Helper: build a Kaleido game with the canonical 3-player, length-9 config
function buildKaleidoGame( seed ) {
    Gamer.counter = 0;
    let gamers = [
        new Gamer( "P1", Gamer.Type.Passive ),
        new Gamer( "P2", Gamer.Type.Passive ),
        new Gamer( "P3", Gamer.Type.Passive )
    ];
    let map = new Map( 9, Map.Shape.Hexagon, Map.DegreesOfFreedom.Six );
    return new Game( gamers, map, Game.Pattern.Kaleido, seed );
}
function buildSnowflakeGame( seed ) {
    Gamer.counter = 0;
    let gamers = [
        new Gamer( "P1", Gamer.Type.Passive ),
        new Gamer( "P2", Gamer.Type.Passive ),
        new Gamer( "P3", Gamer.Type.Passive )
    ];
    let map = new Map( 9, Map.Shape.Hexagon, Map.DegreesOfFreedom.Six );
    return new Game( gamers, map, Game.Pattern.Snowflake, seed );
}
function countHoles( map ) {
    let n = 0;
    for ( let cellId in map.cells ) {
        if ( map.cells[ cellId ].isHole ) ++n;
    }
    return n;
}

T.test( "Kaleido — pattern enum and default are registered", function() {
    T.assertEqual( Game.Pattern.Kaleido, "Kaleido", "Game.Pattern.Kaleido exists" );
    // Constructor default
    Gamer.counter = 0;
    let gamers = [ new Gamer( "P1", Gamer.Type.Passive ), new Gamer( "P2", Gamer.Type.Passive ), new Gamer( "P3", Gamer.Type.Passive ) ];
    let map = new Map( 9, Map.Shape.Hexagon, Map.DegreesOfFreedom.Six );
    let game = new Game( gamers, map, undefined, 0 );
    T.assertEqual( game.resourcePattern, Game.Pattern.Kaleido, "default pattern is Kaleido" );
});

T.test( "Kaleido — getSnowflakeSymmetryCoords returns the full D6 orbit", function() {
    // Generic point: 12 unique pairs
    let coords = getSnowflakeSymmetryCoords( 1, 2 );
    T.assertEqual( coords.length, 12, "orbit of (1,2) has 12 entries" );
    let uniq = new Set( coords.map( p => p[0] + "," + p[1] ) );
    T.assertEqual( uniq.size, 12, "all 12 entries distinct for generic point" );
    // Reflection axis (x=y): orbit collapses to 6 unique pairs
    let onAxis = getSnowflakeSymmetryCoords( 2, 2 );
    let onAxisUniq = new Set( onAxis.map( p => p[0] + "," + p[1] ) );
    T.assertEqual( onAxisUniq.size, 6, "orbit of (2,2) on reflection axis has 6 unique pairs" );
});

T.test( "Kaleido — starting cells are never holes", function() {
    for ( let seed = 0; seed < 30; ++seed ) {
        let game = buildKaleidoGame( seed );
        let startingCells = game.map.getStartingCells();
        for ( let i = 0; i < startingCells.length; ++i ) {
            T.assert( !startingCells[i].isHole,
                "seed " + seed + " starting cell " + startingCells[i].id + " became a hole" );
        }
    }
});

T.test( "Kaleido — origin (0,0) is never a hole", function() {
    for ( let seed = 0; seed < 30; ++seed ) {
        let game = buildKaleidoGame( seed );
        T.assert( !game.map.getCell( 0, 0 ).isHole, "seed " + seed + " origin became a hole" );
    }
});

T.test( "Kaleido — non-hole cells remain connected", function() {
    for ( let seed = 0; seed < 30; ++seed ) {
        let game = buildKaleidoGame( seed );
        T.assert( game.map.areNonHoleCellsConnected(),
            "seed " + seed + " produced a disconnected map" );
    }
});

T.test( "Kaleido — no units are placed on holes", function() {
    for ( let seed = 0; seed < 20; ++seed ) {
        let game = buildKaleidoGame( seed );
        for ( let unitId in game.units ) {
            let unit = game.units[ unitId ];
            T.assert( !unit.currentCell.isHole,
                "seed " + seed + " unit " + unit.id + " placed on hole " + unit.currentCell.id );
        }
    }
});

T.test( "Kaleido — at length 9 produces 6 or 12 extra holes per seed", function() {
    // At default length=9 / DoF=Six there are no DoF holes, so the entire hole
    // count is the Kaleido orbit. Expect 6 (reflection-axis seed) or 12 (generic).
    // Also confirms the algorithm actually runs rather than silently falling back
    // to plain Snowflake.
    for ( let seed = 0; seed < 20; ++seed ) {
        let snow = buildSnowflakeGame( seed );
        let kal  = buildKaleidoGame( seed );
        let extra = countHoles( kal.map ) - countHoles( snow.map );
        T.assert( extra === 6 || extra === 12,
            "seed " + seed + " produced " + extra + " extra holes (expected 6 or 12)" );
    }
});

T.test( "Kaleido — extra hole set is closed under D6", function() {
    for ( let seed = 0; seed < 10; ++seed ) {
        let snow = buildSnowflakeGame( seed );
        let kal  = buildKaleidoGame( seed );
        let snowHoles = {};
        for ( let cellId in snow.map.cells ) {
            if ( snow.map.cells[ cellId ].isHole ) snowHoles[ cellId ] = true;
        }
        let extra = {};
        for ( let cellId in kal.map.cells ) {
            let c = kal.map.cells[ cellId ];
            if ( c.isHole && !snowHoles[ cellId ] ) extra[ cellId ] = c;
        }
        // For any extra hole, its entire D6 orbit must also be in the extra set
        for ( let cellId in extra ) {
            let c = extra[ cellId ];
            let orbit = kal.map.getSnowflakeSymmetryCells( c.x, c.y );
            for ( let i = 0; i < orbit.length; ++i ) {
                T.assert( extra[ orbit[i].id ],
                    "seed " + seed + " extra hole " + cellId + " orbit member " +
                    orbit[i].id + " is not in the extra hole set" );
            }
        }
    }
});

T.test( "Kaleido — same seed produces identical hole set", function() {
    let g1 = buildKaleidoGame( 12345 );
    let g2 = buildKaleidoGame( 12345 );
    let h1 = [], h2 = [];
    for ( let cellId in g1.map.cells ) if ( g1.map.cells[cellId].isHole ) h1.push( cellId );
    for ( let cellId in g2.map.cells ) if ( g2.map.cells[cellId].isHole ) h2.push( cellId );
    h1.sort(); h2.sort();
    T.assertArrayEqual( h1, h2, "hole sets match across runs with seed 12345" );
});

T.test( "Kaleido — the holes can be carved many times", function() {
    function getHoles( game ) {
        return Object.values( game.map.cells ).filter( function( cell ) { return cell.isHole; } ).map( function( cell ) { return cell.id; } ).sort();
    }
    let holesNumbers = [];
    for ( let carvings = 1; carvings <= 6; ++carvings ) {
        let holesNumber = 0;
        for ( let seed = 0; seed < 10; ++seed ) {
            let players = [ new Gamer( "A" ), new Gamer( "B" ), new Gamer( "C" ) ];
            let game = new Game( players, new Map( 9 ), Game.Pattern.Kaleido, seed, gameRules, carvings );
            let holes = getHoles( game );
            holesNumber += holes.length;
            if ( carvings === 1 ) T.assertArrayEqual( holes, getHoles( buildKaleidoGame( seed ) ), "seed " + seed + ": once by default" );
            T.assert( game.map.areNonHoleCellsConnected(), carvings + " times, seed " + seed + ": the map is connected" );
            T.assert( players.every( function( player ) { return Object.keys( player.units ).length === 1; } ), carvings + " times, seed " + seed + ": nobody starts in a hole" );
            T.assert( holes.every( function( cellId ) {
                let coords = cellId.split( "," ).map( Number );
                return game.map.getSnowflakeSymmetryCells( coords[ 0 ], coords[ 1 ] ).every( function( cell ) { return cell.isHole; } );
            } ), carvings + " times, seed " + seed + ": the holes are symmetric" );
        }
        holesNumbers.push( holesNumber );
    }
    T.assert( holesNumbers.every( function( number, index ) { return index === 0 || number > holesNumbers[ index - 1 ]; } ), "each time there are more holes: " + holesNumbers.join() );
});

T.test( "Kaleido — a small map with many holes has fewer neutral units", function() {
    for ( let shape of [ Map.Shape.Hexagon, Map.Shape.Rhombus ] ) {
        for ( let dof in Map.DegreesOfFreedom ) {
            for ( let length = 3; length <= 5; ++length ) {
                for ( let seed = 0; seed < 5; ++seed ) {
                    let game = new Game( [ new Gamer( "A" ), new Gamer( "B" ) ], new Map( length, shape, Map.DegreesOfFreedom[ dof ] ), Game.Pattern.Kaleido, seed, gameRules, 6 );
                    T.assert( Object.values( game.units ).every( function( unit ) { return !unit.currentCell.isHole; } ), [ shape, dof, length, seed ].join() + ": all the units have a place" );
                }
            }
        }
    }
});

T.test( "Kaleido — Snowflake pattern still works after refactor (no extra holes)", function() {
    // Safety check: the refactored getSnowflakeSymmetryCells-based placement
    // must still produce neutrals at the center and in symmetric patterns.
    let game = buildSnowflakeGame( 42 );
    // Under DoF=Six there are no DoF holes, so Snowflake adds zero holes
    T.assertEqual( countHoles( game.map ), 0, "Snowflake adds zero holes at DoF=Six" );
    // Snowflake always tries the center first; verify it has a resource there
    let center = game.map.getCell( 0, 0 );
    T.assert( !!center.currentUnit, "center (0,0) has a neutral after Snowflake" );
});

T.test( "Map — areNonHoleCellsConnected is true for a pristine map", function() {
    let map = new Map( 5, Map.Shape.Hexagon, Map.DegreesOfFreedom.Six );
    T.assert( map.areNonHoleCellsConnected(), "fresh DoF=Six map is connected" );
});

// GAME EVENTS TESTS (utils.js) //

function createEventIntent( unitId, from, to, outcome, denyReason ) {
    return { unitId: unitId, action: "Move", fromX: from[0], fromY: from[1], toX: to[0], toY: to[1], direction: "east", outcome: outcome, denyReason: denyReason };
}
function createEventUnit( id, x, y, playerId ) {
    return { id: id, x: x, y: y, playerId: playerId };
}

T.test( "GameEvent — moved and held", function() {
    let before = [ createEventUnit("A",0,0,"p1"), createEventUnit("B",3,0,"p1") ];
    let after  = [ createEventUnit("A",1,0,"p1"), createEventUnit("B",3,0,"p1") ];
    let events = GameEvent.getEventsOfRound( before, after, [
        createEventIntent( "A", [0,0], [1,0], "Granted" ),
        createEventIntent( "B", [3,0], [3,0], "Granted" )
    ] );
    T.assertEqual( events[0].eventType, GameEvent.Type.Moved, "A moved" );
    T.assertEqual( events[1].eventType, GameEvent.Type.Held, "B held" );
} );

T.test( "GameEvent — conversion involves an attacker and a converted unit", function() {
    let before = [ createEventUnit("A",0,0,"p1"), createEventUnit("B",1,0,"p2") ];
    let after  = [ createEventUnit("A",0,0,"p1"), createEventUnit("B",1,0,"p1") ];
    let events = GameEvent.getEventsOfRound( before, after, [
        createEventIntent( "A", [0,0], [1,0], "Granted" ),
        createEventIntent( "B", [0,0], [1,0], "Denied" ) /* a converted unit inherits the intent of its attacker */
    ] );
    T.assertEqual( events[0].eventType, GameEvent.Type.Captured, "A captured" );
    T.assertEqual( events[0].attackerUnitId, null, "A was not attacked" );
    T.assertEqual( events[1].eventType, GameEvent.Type.Converted, "B was converted" );
    T.assertEqual( events[1].previousPlayerId, "p2", "B belonged to p2" );
    T.assertEqual( events[1].attackerUnitId, "A", "B was converted by A" );
} );

T.test( "GameEvent — defended", function() {
    let units = [ createEventUnit("A",0,0,"p1"), createEventUnit("B",1,0,"p1") ];
    let events = GameEvent.getEventsOfRound( units, units, [ createEventIntent( "A", [0,0], [1,0], "Granted" ) ] );
    T.assertEqual( events[0].eventType, GameEvent.Type.Defended, "A defended B" );
} );

T.test( "GameEvent — denied, with and without a reason", function() {
    let units = [ createEventUnit("A",0,0,"p1") ];
    function getDeniedType( denyReason ) {
        return GameEvent.getEventsOfRound( units, units, [ createEventIntent( "A", [0,0], [1,0], "Denied", denyReason ) ] )[0].eventType;
    }
    T.assertEqual( getDeniedType( Intent.DenyReason.CircularLoop ), GameEvent.Type.DeniedLoop, "loop" );
    T.assertEqual( getDeniedType( Intent.DenyReason.MovementHole ), GameEvent.Type.DeniedHole, "hole" );
    T.assertEqual( getDeniedType( Intent.DenyReason.MovementBlock ), GameEvent.Type.DeniedBlock, "block" );
    T.assertEqual( getDeniedType( undefined ), GameEvent.Type.DeniedBlock, "old recordings have no reason" );
} );

T.test( "swapFactionForRecipient — each player sees itself as self and neutrals as neutral", function() {
    orderedFactions.forEach( function( recipientFaction ) {
        let shownFactions = orderedFactions.map( function( faction ) { return swapFactionForRecipient( faction, recipientFaction ); } );
        T.assertEqual( swapFactionForRecipient( recipientFaction, recipientFaction ), Faction.Self, recipientFaction + " sees itself as self" );
        T.assertEqual( swapFactionForRecipient( Faction.Neutral, recipientFaction ), Faction.Neutral, recipientFaction + " sees neutrals as neutral" );
        T.assertEqual( new Set( shownFactions ).size, orderedFactions.length, recipientFaction + " sees three different factions" );
    } );
} );

T.test( "Map — starting cells are never holes", function() {
    Object.values( Map.Shape ).forEach( function( shape ) {
        Object.values( Map.DegreesOfFreedom ).forEach( function( degreesOfFreedom ) {
            for ( let length = 3; length <= 12; ++length ) {
                let map = new Map( length, shape, degreesOfFreedom );
                map.getStartingCells().forEach( function( cell ) {
                    T.assert( !cell.isHole, "starting cell " + cell.id + " is a hole (length " + length + ", " + shape + ", " + degreesOfFreedom + ")" );
                } );
            }
        } );
    } );
} );

T.test( "Position — the floor is brighter next to the pieces of the player", function() {
    let board = new Board( { length: 5, shape: Map.Shape.Hexagon, diameter: 9, degreesOfFreedom: Map.DegreesOfFreedom.Six } );
    function getPosition( x, y ) { return new Position( board, [x,y].toString(), x, y ); }
    let own = { faction: Faction.Self };
    T.assert( getPosition( 0, 0 ).isNearOwnPiece( { "0,0": own } ), "below a piece" );
    T.assert( getPosition( 1, 0 ).isNearOwnPiece( { "0,0": own } ), "adjacent to a piece" );
    T.assert( !getPosition( 2, 0 ).isNearOwnPiece( { "0,0": own } ), "too far from a piece" );
    T.assert( !getPosition( 1, 0 ).isNearOwnPiece( { "0,0": { faction: Faction.FirstEnemy } } ), "the pieces of the others give no light" );
    let acrossCellId = getCanonicalCoords( 5, 0, 5, Map.Shape.Hexagon ).toString();
    T.assert( getPosition( 4, 0 ).isNearOwnPiece( { [acrossCellId]: own } ), "adjacent across the edge of the map" );
} );

T.test( "Play — the header tells how many pieces the player has, and what has just changed", function() {
    function getStats( change ) {
        let play = { playerStats: { playerUnitCount: 12, totalUnitCount: 34 }, statsElement: document.createElement( "span" ) };
        Play.prototype.renderStats.call( play, change );
        return play.statsElement;
    }
    T.assertEqual( getStats( 0 ).textContent, "You own 12 of 34", "nothing has changed" );
    T.assertEqual( getStats( 2 ).querySelector( ".is-gain" ).textContent, "+2", "some pieces were gained" );
    T.assertEqual( getStats( -1 ).querySelector( ".is-loss" ).textContent, "−1", "some pieces were lost" );
} );

T.test( "Game — each unit has its own emoticon", function() {
    T.assertEqual( new Set( unitEmojis ).size, unitEmojis.length, "there are no repeated emoticons in the pool" );
    let game = new Game( [ new Gamer("A"), new Gamer("B"), new Gamer("C") ], new Map( 9 ), Game.Pattern.Kaleido, 1 );
    T.assert( Object.keys( game.units ).every( function( unitId ) { return unitEmojis.includes( unitId ); } ), "every unit is identified by an emoticon" );
} );

T.test( "Game — maps with more units than emoticons", function() {
    let game = new Game( [ new Gamer("A"), new Gamer("B"), new Gamer("C") ], new Map( 27 ), Game.Pattern.Kaleido, 1 );
    let unitIds = Object.keys( game.units );
    let unitsOnTheMap = Object.values( game.map.cells ).filter( function( cell ) { return cell.currentUnit; } );
    T.assert( unitIds.length > unitEmojis.length, "there are more units than emoticons" );
    T.assertEqual( unitIds.length, unitsOnTheMap.length, "every unit has its own ID" );
} );

// ORDERS AND PATHFINDING TESTS (clientSideController.js) //

function createPathfinderBoard( holeCells ) {
    let board = new Board( { length: 6, shape: MapShape.Hexagon, diameter: 11, degreesOfFreedom: MapDegreesOfFreedom.Six } );
    board.holeCells = holeCells || {};
    return board;
}
function createTraveller( unitId, x, y, targetX, targetY ) {
    return { unitId: unitId, x: x, y: y, targetX: targetX, targetY: targetY };
}

T.test( "Play — the selection box forgets the previous click of the mouse", function() {
    let play = new Play();
    play.selectionBoxElement = document.createElement( "div" );

    // On some systems, the order of a right-click arrives after its button has been released //
    play.isRightClick = true;
    Play.onMouseDownListener( { button: 0, pageX: 10, pageY: 10 }, play );
    Play.onMouseMoveListener( { pageX: 50, pageY: 40 }, play );
    T.assert( play.isSelectionBoxDragging, "the left button draws the box, even after a right-click" );
    T.assertEqual( play.selectionBoxElement.style.width, "40px", "the box follows the mouse" );

    // The box may have been released outside the board, where nobody listens to the click //
    Play.onMouseDownListener( { button: 0, pageX: 20, pageY: 20 }, play );
    T.assert( !play.isSelectionBoxDragging, "a new click does not continue the previous box" );
    Play.onMouseDownListener( { button: 2, pageX: 20, pageY: 20 }, play );
    Play.onMouseMoveListener( { pageX: 60, pageY: 60 }, play );
    T.assert( !play.isSelectionBoxDragging, "the right button does not draw any box" );
} );

T.test( "Play — the keys that extend the selection work on any computer", function() {
    [ "ctrlKey", "metaKey", "altKey", "shiftKey" ].forEach( function( key ) {
        T.assert( isSelectionKeyPressed( { [ key ]: true } ), key + " extends the selection" );
    } );
    T.assert( !isSelectionKeyPressed( {} ), "without any key, the selection is replaced" );
} );

T.test( "Pathfinder — a single unit goes straight to its target", function() {
    let directions = Pathfinder.getNextDirections( [ createTraveller( "A", 0, 0, 3, 0 ) ], createPathfinderBoard() );
    T.assertEqual( directions.A, StepDirection.East, "A goes east" );
} );

T.test( "Pathfinder — the closest unit moves and the other one holds", function() {
    /* Both units are in line with the target, on opposite sides of the same cell */
    let directions = Pathfinder.getNextDirections( [ createTraveller( "A", -2, 0, 1, 0 ), createTraveller( "B", 0, 0, -1, 0 ) ], createPathfinderBoard() );
    T.assertEqual( directions.B, StepDirection.West, "B is the closest one" );
    T.assertEqual( directions.A, null, "A has no equivalent route, so it holds" );
} );

T.test( "Pathfinder — a unit takes an equivalent route if its favourite cell is reserved", function() {
    let farUnit = createTraveller( "A", 0, 0, 2, 2 );
    let board = createPathfinderBoard();
    let steps = Pathfinder.getBestSteps( farUnit, board );
    T.assertEqual( steps.length, 2, "there are two equivalent routes" );
    let reservedCell = steps[ 0 ].cellId.split( "," ).map( Number );
    let nearUnit = createTraveller( "B", reservedCell[0] + 1, reservedCell[1] - 1, reservedCell[0], reservedCell[1] );
    let directions = Pathfinder.getNextDirections( [ farUnit, nearUnit ], board );
    T.assertEqual( directions.A, steps[ 1 ].direction, "A takes the second route" );
} );

T.test( "Pathfinder — no unit steps into a hole", function() {
    let steps = Pathfinder.getBestSteps( createTraveller( "A", 0, 0, 3, 0 ), createPathfinderBoard( { "1,0": true } ) );
    T.assert( steps.length > 0, "there is a way around the hole" );
    T.assert( steps.every( function( step ) { return step.cellId !== "1,0"; } ), "the hole is avoided" );
} );

T.test( "ServerController — human units hold when they receive no command", function() {
    let ctrl = createTestController();
    let playerId = capturedMessages[0].playerId;
    let friendlyUnit = capturedMessages[0].initialState.visibleUnits.find( function(u) { return u.isFriendly; } );
    let targetCell = ctrl.game.units[ friendlyUnit.unitId ].currentCell.getAdjacentCells().find( function( cell ) { return !cell.isHole; } );
    ctrl.game.units[ friendlyUnit.unitId ].setTargetIntent( targetCell );
    ctrl.handleSubmitCommands( { playerId: playerId, commands: [] } );
    let queuedIntent = ctrl.game.units[ friendlyUnit.unitId ].currentIntent;
    T.assertEqual( queuedIntent.action, Intent.Action.Hold, "the server does not remember the previous step" );
} );

T.test( "Pathfinder — many units attack the same hostile unit together", function() {
    /* All the units are next to the target */
    let travellers = [ createTraveller( "A", -2, 0, -1, 0 ), createTraveller( "B", 0, 0, -1, 0 ), createTraveller( "C", -1, 1, -1, 0 ) ];
    let directions = Pathfinder.getNextDirections( travellers, createPathfinderBoard(), { "-1,0": true } );
    T.assertEqual( directions.A, StepDirection.East, "A attacks from the west" );
    T.assertEqual( directions.B, StepDirection.West, "B attacks from the east" );
    T.assert( directions.C, "C attacks too" );
    directions = Pathfinder.getNextDirections( travellers, createPathfinderBoard() );
    T.assertEqual( Object.values( directions ).filter( function( direction ) { return direction; } ).length, 1, "only one unit goes to a cell without enemies" );
} );

T.test( "Pathfinder — a unit goes around an attacker to join it, or else it defends it", function() {
    let board = createPathfinderBoard();
    let farUnit = createTraveller( "B", 0, 0, 1, 1 );
    let steps = Pathfinder.getBestSteps( farUnit, board );
    T.assertEqual( steps.length, 2, "there are two equivalent routes" );
    steps.forEach( function( step, index ) {
        let attackerCell = step.cellId.split( "," ).map( Number );
        let attacker = createTraveller( "A", attackerCell[0], attackerCell[1], 1, 1 );
        let directions = Pathfinder.getNextDirections( [ farUnit, attacker ], board, { "1,1": true } );
        T.assert( directions.A, "A attacks" );
        T.assertEqual( directions.B, steps[ 1 - index ].direction, "B takes the free route" );
    } );

    /* Both units are in line with the target, so there is only one route */
    let directions = Pathfinder.getNextDirections( [ createTraveller( "B", 0, 0, 2, 0 ), createTraveller( "A", 1, 0, 2, 0 ) ], board, { "2,0": true } );
    T.assertEqual( directions.A, StepDirection.East, "A attacks" );
    T.assertEqual( directions.B, StepDirection.East, "B defends A from behind" );
} );

T.test( "Events — each one has its own animation", function() {
    function getAnimations( eventType, direction ) { // Gets the classes of a unit after some event //
        let unitElement = document.createElement( "div" );
        playEventAnimation( eventType, direction, Faction.Self, Faction.FirstEnemy, unitElement, document.createElement( "div" ) );
        return unitElement.className;
    }
    T.assertEqual( getAnimations( GameEvent.Type.Moved, StepDirection.East ), "anim-move-east", "a unit that moves" );
    T.assertEqual( getAnimations( GameEvent.Type.DeniedBlock, StepDirection.East ), "anim-bump-east", "a unit that is denied" );
    T.assertEqual( getAnimations( GameEvent.Type.Captured, StepDirection.West ), "anim-bump-west", "a unit that captures another one" );
    T.assertEqual( getAnimations( GameEvent.Type.Defended, StepDirection.West ), "anim-bump-west", "a unit that defends another one" );
    T.assertEqual( getAnimations( GameEvent.Type.Converted, StepDirection.West ), "anim-converted", "a unit that is captured" );
    T.assertEqual( getAnimations( GameEvent.Type.Held, StepDirection.North ), "", "a unit that holds" );
} );

T.test( "Arrows — nothing is left behind when a piece has no order anymore", function() {
    let stepElement = document.createElement( "span" );
    setArrow( stepElement, StepDirection.East );
    T.assertEqual( stepElement.className, "arrow-east", "the arrow" );
    setArrow( stepElement, StepDirection.West );
    T.assertEqual( stepElement.className, "arrow-west", "another arrow" );
    setArrow( stepElement, null );
    T.assertEqual( stepElement.className, "", "no arrow" );
} );

T.test( "Outcomes — each piece shows what it has just done", function() {
    let positionElement = document.createElement( "label" );
    positionElement.className = "is-internal";
    function getSigns( eventType, direction, previousFaction, isBrief ) {
        setOutcome( positionElement, eventType, direction, previousFaction, isBrief );
        return positionElement.className;
    }
    T.assertEqual( getSigns( GameEvent.Type.Moved, StepDirection.East, null, false ), "is-internal outcome-moved toward-east", "it moved" );
    T.assertEqual( getSigns( GameEvent.Type.Captured, StepDirection.West, null, true ), "is-internal outcome-captured toward-west is-brief", "it captured, and its next order is known" );
    T.assertEqual( getSigns( GameEvent.Type.Defended, StepDirection.West, null, false ), "is-internal outcome-defended toward-west", "it defended" );
    T.assertEqual( getSigns( GameEvent.Type.DeniedBlock, StepDirection.NorthEast, null, false ), "is-internal outcome-stopped toward-north-east", "it was denied" );
    T.assertEqual( getSigns( GameEvent.Type.Held, StepDirection.East, null, false ), "is-internal outcome-stopped toward-east", "its target was invulnerable" );
    T.assertEqual( getSigns( GameEvent.Type.Converted, StepDirection.East, Faction.Neutral, false ), "is-internal was-neutral", "it was converted: the direction is the one of its attacker" );
    T.assertEqual( getSigns( GameEvent.Type.Held, StepDirection.North, null, true ), "is-internal", "it held on purpose" );
    T.assertEqual( getSigns( null ), "is-internal", "there is nothing to show" );
} );

T.test( "Spotted enemies — only those that were not in sight", function() {
    let units = [
        { unitId: "own", faction: Faction.Self }, { unitId: "neutral", faction: Faction.Neutral },
        { unitId: "new", faction: Faction.FirstEnemy }, { unitId: "old", faction: Faction.SecondEnemy }
    ];
    T.assertEqual( Object.keys( getSpottedUnitIds( units, { "old": true } ) ).join(), "new", "the other units are ignored" );
} );

T.test( "Play — the pieces attack the same target together, but they do not crowd a friend", function() {
    function getNextDirections( targetIsFriendly, createOrder ) {
        let play = new Play();
        play.board = createPathfinderBoard();
        let target = new Piece( { unitId: "T", x: 0, y: 0, isFriendly: targetIsFriendly } );
        let west = new Piece( { unitId: "W", x: -1, y: 0, isFriendly: true } );
        let east = new Piece( { unitId: "E", x: 1, y: 0, isFriendly: true } );
        [ target, west, east ].forEach( function( piece ) {
            play.pieces[ piece.unitId ] = piece;
            play.piecesByCell[ [piece.x,piece.y].toString() ] = piece;
        } );
        play.orders = { "W": createOrder( StepDirection.East ), "E": createOrder( StepDirection.West ) };
        play.planOrders();
        return [ west.nextDirection, east.nextDirection ].filter( function( direction ) { return direction; } );
    }
    T.assertEqual( getNextDirections( false, function( direction ) { return Order.createMarch( direction ); } ).length, 2, "two marching pieces attack together" );
    T.assertEqual( getNextDirections( false, function( direction ) { return Order.createMove( 0, 0, "T" ); } ).length, 2, "two chasing pieces attack together" );
    T.assertEqual( getNextDirections( true, function( direction ) { return Order.createMove( 0, 0, "T" ); } ).length, 1, "only one piece defends a friend" );
    T.assertEqual( getNextDirections( true, function( direction ) { return Order.createMarch( direction ); } ).length, 1, "marching pieces do not crowd a friendly piece" );
} );

T.test( "Resolution — a double attack succeeds even if one attacker is under attack", function() {
    function playAttack( attackersNumber ) {
        let setup = createTestGame( 5 );
        let target = placeUnit( setup.game, setup.gamers[1], 0, 0 );
        let attackers = [ placeUnit( setup.game, setup.gamers[0], -1, 0 ), placeUnit( setup.game, setup.gamers[0], 1, 0 ) ];
        let defender = placeUnit( setup.game, setup.gamers[1], -2, 0 );
        setup.game.playNextRound();
        attackers.slice( 0, attackersNumber ).forEach( function( attacker ) { attacker.setTargetIntent( target.currentCell ); } );
        defender.setTargetIntent( attackers[ 0 ].currentCell );
        setup.game.playNextRound();
        return target.currentPlayer.id === setup.gamers[ 0 ].id;
    }
    T.assert( !playAttack( 1 ), "a single attacker is stopped by the defender" );
    T.assert( playAttack( 2 ), "the second attacker captures the target" );
} );

// PLAYER MEMORY TESTS (clientSideController.js) //

function createTestSettings( seed ) {
    return {
        players: [
            { name: "Human", type: Gamer.Type.Human },
            { name: "Bot",   type: Gamer.Type.Aggressive }
        ],
        mapConfig: { length: 5, shape: MapShape.Hexagon, degreesOfFreedom: MapDegreesOfFreedom.Six },
        resourcePattern: Game.Pattern.Kaleido,
        cheats: {},
        seed: seed
    };
}

T.test( "PlayerMemory — orders and ghosts are loaded as they were saved", function() {
    let memory = new PlayerMemory( generateUUID() );
    memory.seatKey = "secret";
    memory.save( { "A": Order.createMarch( StepDirection.East ) }, { "1,0": "N" } );
    let loadedMemory = new PlayerMemory( memory.gameId );
    loadedMemory.load();
    T.assertEqual( JSON.stringify( loadedMemory.orders ), JSON.stringify( memory.orders ), "same standing orders" );
    T.assertEqual( JSON.stringify( loadedMemory.ghosts ), JSON.stringify( memory.ghosts ), "same ghosts" );
    T.assertEqual( loadedMemory.seatKey, "secret", "same key of the seat" );
    let unknownMemory = new PlayerMemory( generateUUID() );
    unknownMemory.load();
    T.assertEqual( Object.keys( unknownMemory.orders ).length, 0, "an unknown game has no orders" );
    window.sessionStorage.removeItem( PlayerMemory.KEY_PREFIX + memory.gameId );
} );

T.test( "Connect button — its label tells which server is going to be used", function() {
    T.assertEqual( getConnectLabel( "" ), "Play locally", "no address" );
    T.assertEqual( getConnectLabel( "  " ), "Play locally", "empty address" );
    T.assertEqual( getConnectLabel( LocalConnection.ADDRESS ), "Play locally", "server of this browser" );
    T.assertEqual( getConnectLabel( "192.168.1.5:8080" ), "Connect", "somebody else's server" );
} );

T.test( "RemoteConnection — addresses written by the player", function() {
    T.assertEqual( RemoteConnection.getURL( "192.168.1.5:8080" ), "ws://192.168.1.5:8080/", "IP and port" );
    T.assertEqual( RemoteConnection.getURL( "example.com" ), "ws://example.com/", "domain" );
    T.assertEqual( RemoteConnection.getURL( "https://example.com/game" ), "wss://example.com/game", "secure address" );
    T.assertEqual( RemoteConnection.getURL( "ftp://example.com" ), null, "wrong protocol" );
    T.assertEqual( RemoteConnection.getURL( "http://" ), null, "incomplete address" );
} );

// GAME SERVER TESTS //

function createFakeConnection() { // Creates a connection that remembers everything that it receives //
    return {
        messages: [],
        closeReason: null,
        send: function( message ) { this.messages.push( message ); },
        close: function( reason ) { this.closeReason = reason; }
    };
}

function createTestServer( line ) { // Creates a server with some options //
    let options = { length: "5", players: "Human,Aggressive", ...( line ? GameSettings.parse( line ) : {} ) };
    return new GameServer( new GameSettings().getCopyWith( options ), function() {}, createFakeArchive() );
}

function join( server, request ) { // Connects a new client to a server, and asks for a seat //
    let client = createFakeConnection();
    server.addConnection( client );
    client.onMessage( { type: "JoinGame", ...request } );
    client.getTypes = function() { return client.messages.map( function( message ) { return message.type; } ); };
    client.getLast = function() { return client.messages[ client.messages.length - 1 ]; };
    client.submit = function( commands ) { client.onMessage( { type: "SubmitCommands", commands: commands || [] } ); };
    return client;
}

T.test( "GameServer — many games at the same time, without interferences", function() {
    let server = createTestServer();
    let clients = [ join( server ), join( server ) ];
    let gameInits = clients.map( function( client ) { return client.messages[0]; } );
    T.assertEqual( Object.keys( server.games ).length, 2, "there are two games" );
    T.assert( gameInits[0].gameId !== gameInits[1].gameId, "each game has its own ID" );
    T.assertEqual( gameInits[1].playerId, gameInits[0].playerId, "the IDs of the players do not depend on the other games" );
    clients[0].submit();
    T.assertEqual( clients[0].messages.length, 2, "the first client receives its round" );
    T.assertEqual( clients[1].messages.length, 1, "the second client does not" );
} );

T.test( "GameServer — a game is resumed from the same state, by one client at a time", function() {
    let server = createTestServer( "seed=7" );
    let oldClient = join( server );
    let gameInit = oldClient.messages[0];
    let unitId = gameInit.initialState.visibleUnits.find( function( unit ) { return unit.isFriendly; } ).unitId;
    for ( let i = 0; i < 3; ++i ) {
        oldClient.submit( [ new Command( unitId, "March", null, null, 1, 0 ) ] );
    }
    let lastResult = oldClient.getLast();

    // Another client joins the game //
    let newClient = join( server, { gameId: gameInit.gameId } );
    let newGameInit = newClient.messages[0];
    let controller = server.games[ gameInit.gameId ].controller;
    T.assertEqual( newGameInit.type, "GameInit", "the game is initialised again" );
    T.assertEqual( newGameInit.gameId, gameInit.gameId, "same game" );
    T.assertEqual( JSON.stringify( { ...newGameInit.initialState, events: null } ), JSON.stringify( { ...lastResult, events: null } ), "same state" );
    T.assert( oldClient.closeReason, "the previous client is told that it cannot play anymore" );
    let messagesCount = oldClient.messages.length;
    oldClient.submit();
    T.assertEqual( controller.game.roundCounter, lastResult.roundNumber, "the previous client is ignored" );

    // The player leaves, but the game stays //
    newClient.onClose();
    T.assertEqual( server.games[ gameInit.gameId ].getState(), HostedGame.State.Waiting, "nobody is playing, but the game is still there" );
    T.assertEqual( oldClient.messages.length, messagesCount, "the previous client has not received anything else" );
} );

T.test( "GameServer — unknown and erased games", function() {
    let server = createTestServer();
    [ "unknown", "constructor" ].forEach( function( gameId ) {
        T.assertArrayEqual( join( server, { gameId: gameId } ).getTypes(), [ "JoinRefused" ], "the game \"" + gameId + "\" is not found" );
    } );
    let client = join( server );
    let gameId = client.messages[0].gameId;
    server.endGame( gameId );
    T.assert( client.closeReason, "the client is told that the game has been erased" );
    T.assertArrayEqual( join( server, { gameId: gameId } ).getTypes(), [ "JoinRefused" ], "an erased game is not found" );
} );

T.test( "GameServer — a game that is over stays over when resumed", function() {
    let server = createTestServer();
    let client = join( server );
    let controller = Object.values( server.games )[ 0 ].controller;
    T.assert( !controller.isOver(), "the game has just started" );
    controller.game.players[ client.messages[0].playerId ].status = Gamer.Status.Defeated;
    T.assert( controller.isOver(), "the game is over" );
    T.assertArrayEqual( join( server, { gameId: controller.gameId } ).getTypes(), [ "GameInit", "GameOver" ], "the final banner is shown again" );
} );

T.test( "GameServer — a round is played only when all the players are ready", function() {
    let server = createTestServer( "players=Human,External" );
    let human = join( server );
    human.submit();
    T.assertArrayEqual( human.getTypes(), [ "GameInit", "Waiting" ], "the first player waits for the second one" );
    let external = join( server, { playerType: "External" } );
    T.assertEqual( external.messages[0].gameId, human.messages[0].gameId, "the second player joins the same game" );
    T.assert( external.messages[0].seatKey !== human.messages[0].seatKey, "each seat has its own key" );
    external.submit();
    T.assertEqual( human.getLast().roundNumber, 2, "the first player receives the round" );
    T.assertEqual( external.getLast().roundNumber, 2, "the second player receives the round" );

    // Late commands are ignored //
    human.onMessage( { type: "SubmitCommands", roundNumber: 1, commands: [] } );
    external.submit();
    T.assertEqual( external.getLast().type, "Waiting", "the commands of an old round do not count" );

    // The game is paused while somebody is away, for example to refresh the page //
    human.submit();
    T.assertEqual( external.getLast().roundNumber, 3, "the next round" );
    human.onClose();
    external.submit();
    T.assertEqual( external.getLast().type, "Waiting", "the game waits for the player that has left" );
    T.assertEqual( Object.values( server.games )[0].getState(), HostedGame.State.Waiting, "and the host can see it" );
    human = join( server, { gameId: human.messages[0].gameId, seatKey: human.messages[0].seatKey } );
    human.submit();
    T.assertEqual( external.getLast().roundNumber, 4, "the game goes on when the player is back" );
} );

T.test( "GameServer — nobody can play on behalf of somebody else", function() {
    let server = createTestServer( "players=Human,Human" );
    let players = [ join( server ), join( server ) ];
    let gameId = players[0].messages[0].gameId;
    let controller = server.games[ gameId ].controller;
    T.assertEqual( Object.keys( server.games ).length, 1, "both players are in the same game" );
    players[0].onMessage( { type: "SubmitCommands", playerId: players[1].messages[0].playerId, commands: [] } );
    T.assertArrayEqual( Object.keys( controller.pendingCommands ), [ players[0].messages[0].playerId ], "the ID of the player is up to the server" );
    T.assertArrayEqual( join( server, { gameId: gameId } ).getTypes(), [ "JoinRefused" ], "the game is full" );

    // Only the owner can take a seat again, until it is kicked //
    players[0].onClose();
    T.assertArrayEqual( join( server, { gameId: gameId } ).getTypes(), [ "JoinRefused" ], "the seat is still reserved" );
    let sameSeat = join( server, { gameId: gameId, seatKey: players[0].messages[0].seatKey } );
    T.assertEqual( sameSeat.messages[0].playerId, players[0].messages[0].playerId, "the owner is back" );
    server.kick( gameId, sameSeat.messages[0].playerId );
    T.assert( sameSeat.closeReason, "the player is told that it has been kicked" );
    players[1].submit();
    T.assertEqual( players[1].getLast().type, "Waiting", "the game waits for a new player" );
    let substitute = join( server );
    T.assertEqual( substitute.messages[0].gameId, gameId, "somebody else takes the seat" );
    T.assertArrayEqual( join( server, { gameId: gameId, seatKey: players[0].messages[0].seatKey } ).getTypes(), [ "JoinRefused" ], "the old key does not work anymore" );
} );

T.test( "GameServer — whoever looks for a game never gets one that somebody has left", function() {
    let server = createTestServer( "players=Human,Human" );
    let client = join( server );
    client.onClose();
    T.assert( join( server ).messages[0].gameId !== client.messages[0].gameId, "a new game is better" );
    let preparedGame = createTestServer().startGame( new GameSettings() );
    T.assert( preparedGame.isOpenTo( Gamer.Type.Human ), "a game prepared by the host is available" );
    T.assert( !preparedGame.isOpenTo( Gamer.Type.External ), "but only to the right type of player" );
    T.assertArrayEqual( join( server, { playerType: "External" } ).getTypes(), [ "JoinRefused" ], "this server is for people only" );
} );

T.test( "GameServer — custom games are up to the host, and last as long as their players", function() {
    let request = { playerType: "External", settings: { players: "External,External", length: "4" } };
    T.assertArrayEqual( join( createTestServer(), request ).getTypes(), [ "JoinRefused" ], "no custom games by default" );
    let server = createTestServer( "customGames=true" );
    let first = join( server, request );
    T.assertEqual( first.messages[0].mapConfig.length, 4, "the options are those of the client" );
    T.assertArrayEqual( join( server, { playerType: "External" } ).getTypes(), [ "JoinRefused" ], "nobody else ends up there by chance" );
    let second = join( server, { playerType: "External", gameId: first.messages[0].gameId } );
    T.assertEqual( second.messages[0].type, "GameInit", "the ID is needed" );
    T.assertArrayEqual( join( server, { ...request, settings: { customGames: "true" } } ).getTypes(), [ "JoinRefused" ], "the server itself is not up to the clients" );
    T.assertArrayEqual( join( server, { ...request, settings: { length: "1000" } } ).getTypes(), [ "JoinRefused" ], "the options must be valid" );
    first.onClose();
    T.assertEqual( Object.keys( server.games ).length, 1, "somebody is still playing" );
    second.onClose();
    T.assertEqual( Object.keys( server.games ).length, 0, "the game is erased" );
} );

T.test( "GameServer — old games are erased", function() {
    let server = createTestServer( "keepHours=2" );
    let clients = [ join( server ), join( server ), join( server ) ];
    clients[0].onClose();
    clients[1].onClose();
    let games = Object.values( server.games );
    games[0].lastTime -= 3*60*60*1000;
    games[2].lastTime -= 3*60*60*1000;
    server.eraseOldGames();
    T.assertArrayEqual( Object.values( server.games ), [ games[1], games[2] ], "only if nobody has been playing for too long" );
} );

T.test( "GameServer — the players choose their names", function() {
    let server = createTestServer( "record=true players=Human,Human,Human names=,Host" );
    let clients = [ join( server, { name: "  Alice\u0007\u001b[2J\n" } ), join( server, { name: "" } ), join( server, { name: { a: 1 } } ) ];
    let gameId = clients[0].messages[0].gameId;
    let players = server.games[ gameId ].controller.game.players;
    T.assertEqual( players.p1.name, "Alice[2J", "the invisible characters are removed" );
    T.assertEqual( players.p2.name, "Host", "the name given by the host" );
    T.assertEqual( players.p3.name, "Player 3", "the default name" );
    T.assertEqual( GameSettings.getValidName( "x".repeat( 100 ) ).length, GameSettings.MAX_NAME_LENGTH, "a name cannot be too long" );
    T.assertEqual( ServerTerminal.getPlayersLabel( server.games[ gameId ] ), 'p1 Human "Alice[2J", p2 Human "Host", p3 Human', "the host can read the names" );
    T.assert( !clients.some( function( client ) { return JSON.stringify( client.messages ).includes( "Alice" ); } ), "the other players do not know them" );
    server.kick( gameId, "p1" );
    T.assertEqual( players.p1.name, "Player 1", "a free seat has no name" );
} );

T.test( "GameServer — whoever resigns is replaced by a computer player, and the others go on", function() {
    let server = createTestServer( "record=true players=Human,Human substitute=Hunter seed=5" );
    let alice = join( server ), bob = join( server );
    let gameId = alice.messages[0].gameId;
    let game = server.games[ gameId ];
    let seatKey = bob.messages[0].seatKey;
    alice.submit();
    T.assertEqual( alice.getLast().type, "Waiting", "the first player is waiting" );
    let messagesCount = alice.messages.length;
    bob.onMessage( { type: "Resign" } );
    T.assertEqual( bob.getLast().type + bob.getLast().result, "GameOverResignation", "the game is over for the second player" );
    T.assertArrayEqual( alice.messages.slice( messagesCount ).map( function( message ) { return message.type; } ), [ "RoundResult" ], "the first one goes on, and nobody says what has happened" );
    T.assertEqual( game.getState(), HostedGame.State.Playing, "nobody is missing" );
    let previousCells = JSON.stringify( game.controller.buildUnitRecords() );
    for ( let i = 0; i < 5; ++i ) alice.submit();
    T.assert( JSON.stringify( game.controller.buildUnitRecords() ) !== previousCells, "the substitute moves its units" );
    messagesCount = bob.messages.length;
    bob.submit();
    bob.onMessage( { type: "Resign" } );
    T.assertEqual( bob.messages.length, messagesCount, "the second player cannot do anything else" );
    [ { gameId: gameId, seatKey: seatKey }, { gameId: gameId } ].forEach( function( request ) {
        T.assertEqual( join( server, request ).getLast().type, "JoinRefused", "the second player cannot come back, nor take the seat of the first one" );
    } );
    alice.onMessage( { type: "Resign" } );
    T.assertEqual( game.getState(), HostedGame.State.Over, "nobody is left" );
    T.assertEqual( server.getRecordings().length, 1, "the recording is complete" );
} );

T.test( "GameServer — whoever keeps the others waiting is reminded, then replaced", function() {
    let server = createTestServer( "players=Human,Human,Human" );
    let clients = [ join( server ), join( server ), join( server ) ];
    let game = Object.values( server.games )[ 0 ];
    let wait = function( minutes ) { // Pretends that some time has passed //
        if ( game.controller.waitingTime !== null ) game.controller.waitingTime -= minutes*60*1000;
        server.checkLatePlayers();
    };
    server.checkLatePlayers();
    T.assertEqual( clients[1].getLast().type, "GameInit", "nobody is waiting yet" );
    clients[0].submit();
    server.checkLatePlayers();
    T.assertEqual( clients[1].getLast().type, "GameInit", "there is no hurry" );
    wait( 1 );
    wait( 1 );
    T.assertArrayEqual( clients[1].getTypes(), [ "GameInit", "Reminder" ], "the late players are reminded only once" );
    T.assertEqual( clients[1].getLast().maxWait, null, "they can take all the time they need" );
    T.assertEqual( clients[0].getLast().type, "Waiting", "the first player is not late" );
    server.settings = server.settings.getCopyWith( { maxWait: "5" } );
    wait( 1 );
    T.assertEqual( game.seats.length, 3, "it is not too late" );
    clients[1].submit();
    clients[2].onClose();
    wait( 5 );
    T.assertArrayEqual( game.seats.map( function( seat ) { return seat.playerId; } ), [ "p1", "p2" ], "the player that has left is replaced" );
    T.assertEqual( clients[0].getLast().type, "RoundResult", "the game goes on" );
    T.assertEqual( game.controller.waitingTime, null, "nobody is waiting in the new round" );
    clients[0].submit();
    clients[0].onClose();
    wait( 5 );
    T.assertEqual( game.seats.length, 2, "nobody is replaced when nobody is waiting" );
    clients[1].submit();
    wait( 1 );
    let newClient = join( server, { gameId: game.controller.gameId, seatKey: clients[0].messages[0].seatKey } );
    wait( 1 );
    T.assertEqual( newClient.getLast().type + newClient.getLast().maxWait, "Reminder5", "whoever comes back is reminded too" );
    wait( 5 );
    T.assert( newClient.closeReason, "an idle player is replaced, even if it is connected" );
    T.assertEqual( clients[1].getLast().type, "RoundResult", "the last player goes on" );
} );

T.test( "GameServer — a recording is available only when nobody is playing anymore", function() {
    let server = createTestServer( "record=true players=Human,Human" );
    let clients = [ join( server ), join( server ) ];
    let gameId = clients[0].messages[0].gameId;
    let getRecording = function( gameId ) {
        clients[0].onMessage( { type: "GetRecording", gameId: gameId } );
        return clients[0].getLast();
    };
    T.assert( clients[0].messages[0].isRecorded, "the players know that the game is recorded" );
    T.assertEqual( getRecording( gameId ).type, "RecordingRefused", "a recording would show everything" );
    T.assertEqual( server.getRecordings().length, 0, "it is not listed yet" );
    server.games[ gameId ].controller.game.status = Game.Status.Over;
    server.games[ gameId ].controller.closeRecording();
    T.assertEqual( new Recording( getRecording( gameId ).text ).header.gameId, gameId, "the recording is complete" );
    T.assertEqual( server.getRecordings()[0].gameId, gameId, "it is listed" );
    server.endGame( gameId );
    T.assertEqual( getRecording( gameId ).type, "Recording", "it is available even when its game is erased" );
    [ "unknown", undefined, null, "toString" ].forEach( function( gameId ) {
        T.assertEqual( getRecording( gameId ).type, "RecordingRefused", "there is no recording for " + gameId );
    } );
} );

T.test( "ServerController — the host turns a cheat on and off during the game", function() {
    let server = createTestServer( "players=Human,Human length=9 pattern=Empty" );
    let players = [ join( server ), join( server ) ];
    let controller = Object.values( server.games )[ 0 ].controller;
    let getVisibleUnits = function() { return players.map( function( player ) { return player.getLast().initialState.visibleUnits.length; } ); };
    T.assertArrayEqual( getVisibleUnits(), [ 1, 1 ], "the players do not see each other" );
    controller.setCheat( Game.Cheat.NoFogOfWar, true );
    T.assertArrayEqual( getVisibleUnits(), [ 2, 2 ], "both players see everything" );
    controller.setCheat( Game.Cheat.NoFogOfWar, false );
    T.assertArrayEqual( getVisibleUnits(), [ 1, 1 ], "the fog is back" );
} );

T.test( "ServerController — wrong commands do no harm", function() {
    let ctrl = createTestController();
    let playerId = ctrl.remotePlayerIds[ 0 ];
    let unitId = Object.keys( ctrl.game.players[ playerId ].units )[ 0 ];
    let wrongCommands = [
        null, "text", {}, { unitId: "constructor", commandType: "Hold" }, { unitId: unitId },
        { unitId: unitId, commandType: "Move" },
        { unitId: unitId, commandType: "Move", targetX: 1e15, targetY: 0 },
        { unitId: unitId, commandType: "Move", targetX: "1", targetY: 0.5 },
        { unitId: unitId, commandType: "March", directionX: Infinity, directionY: 0 }
    ];
    [ wrongCommands, "text", null, undefined ].forEach( function( commands ) {
        ctrl.handleSubmitCommands( { playerId: playerId, commands: commands } );
    } );
    T.assertEqual( ctrl.game.roundCounter, 5, "all the rounds have been played" );
    let unit = ctrl.game.units[ unitId ];
    T.assertArrayEqual( [ unit.currentCell.x, unit.currentCell.y ], [ ctrl.game.players[ playerId ].originX, ctrl.game.players[ playerId ].originY ], "the unit has not moved" );
} );

// SETTINGS AND TERMINAL TESTS (gameSettings.js, serverTerminal.js) //

function getError( fn ) { // Gets the message of the error thrown by a function, if any //
    try {
        fn();
    } catch ( e ) {
        return e.message;
    }
    return null;
}

T.test( "GameSettings — valid and invalid options", function() {
    let settings = new GameSettings().getCopyWith( { LENGTH: "7", players: "human, hunter", cheats: "showintents", seed: "0", names: "Ann,Bob Smith" } );
    T.assertEqual( JSON.stringify( settings.getChanges() ), JSON.stringify( { players: "Human,Hunter", names: "Ann,Bob Smith", length: "7", seed: "0", cheats: "ShowIntents" } ), "the case of the letters does not matter" );
    let config = settings.getGameConfig();
    T.assertEqual( JSON.stringify( config.players ), JSON.stringify( [ { name: "Ann", type: "Human" }, { name: "Bob Smith", type: "Hunter" } ] ), "players" );
    T.assertEqual( config.seed, 0, "the seed can be zero" );
    T.assertEqual( config.speed, null, "no speed by default" );
    T.assertEqual( config.mapConfig.degreesOfFreedom, MapDegreesOfFreedom.Six, "degrees of freedom" );
    T.assertEqual( settings.getCopyWith( { length: "" } ).get( "length" ), "9", "an empty value goes back to the default" );
    [ { unknown: "1" }, { constructor: "1" }, { length: "2" }, { length: "25" }, { length: "5.5" }, { length: "abc" }, { front: "2" }, { turn: "4" }, { majority: "maybe" }, { shape: "MirroredHexagon" }, { shape: "Rhombus", players: "Human,Human,Human" }, { players: "Hunter,Hunter" }, { players: "Human,," }, { record: "maybe" }, { speed: "-1" } ].forEach( function( nameToText ) {
        T.assert( getError( function() { settings.getCopyWith( nameToText ); } ), JSON.stringify( nameToText ) + " is refused" );
    } );
    T.assertEqual( settings.get( "length" ), "7", "the settings never change" );
} );

T.test( "GameSettings — text of the options", function() {
    T.assertEqual( JSON.stringify( GameSettings.parse( " length=7  names=Ann,Bob Smith seed= " ) ), JSON.stringify( { length: "7", names: "Ann,Bob Smith", seed: "" } ), "the values can contain spaces" );
    T.assert( getError( function() { GameSettings.parse( "length 7" ); } ), "the sign = is needed" );
    let settings = new GameSettings().getCopyWith( { names: "Ann,Bob & Co", length: "5" } );
    let search = getSearch( settings.getChanges() );
    T.assertEqual( search, "?names=Ann,Bob+%26+Co&length=5", "the URL is easy to read" );
    T.assertEqual( JSON.stringify( new GameSettings().getCopyWith( Object.fromEntries( new URLSearchParams( search ) ) ).getChanges() ), JSON.stringify( settings.getChanges() ), "the URL gives the same options" );
    T.assertEqual( getSearch( new GameSettings().getChanges() ), "", "the default options are not in the URL" );
} );

T.test( "GameSettings — every combination of map and players can start", function() {
    let errors = [];
    Object.keys( GameSettings.MAX_PLAYERS ).forEach( function( shape ) {
        T.assertEqual( new Map( 9, shape ).getStartingCells().length, GameSettings.MAX_PLAYERS[ shape ], "starting positions of the shape " + shape );
        [ 3, 4, 5, 9 ].forEach( function( length ) {
            Object.keys( MapDegreesOfFreedom ).forEach( function( dof ) {
                Object.keys( Game.Pattern ).forEach( function( pattern ) {
                    let server = createTestServer( "players=" + Array( GameSettings.MAX_PLAYERS[ shape ] ).fill( "Human" ).join( "," ) + " seed=1 shape=" + shape + " length=" + length + " dof=" + dof + " pattern=" + pattern );
                    let game = server.startGame( server.settings ).controller.game;
                    let cellIds = new Set( Object.values( game.units ).map( function( unit ) { return unit.currentCell.id; } ) );
                    let areAllPlaying = Object.values( game.players ).slice( 0, -1 ).every( function( player ) { return player.getTotalUnits() === 1 && player.status === Gamer.Status.Playing; } );
                    if ( !areAllPlaying || cellIds.size !== Object.keys( game.units ).length ) errors.push( [ shape, length, dof, pattern ].join( " " ) );
                } );
            } );
        } );
    } );
    T.assertArrayEqual( errors, [], "all the players have their own starting cell" );
} );

T.test( "ServerTerminal — commands of the host", function() {
    let lines = [];
    let server = createTestServer();
    let terminal = new ServerTerminal( server, function( text ) { lines.push( text ); }, function() { lines = []; }, function( pageName, gameId ) { return gameId; } );
    terminal.execute( "set length=6 players=Human,Human" );
    T.assertEqual( server.settings.get( "length" ), "6", "the options have changed" );
    terminal.execute( "set length=7 shape=Triangle" );
    T.assertEqual( server.settings.get( "length" ), "6", "nothing changes if some option is wrong" );
    terminal.execute( "new length=4" );
    T.assertEqual( server.settings.get( "length" ), "6", "the options of a single game are not those of the next ones" );
    let gameId = Object.keys( server.games )[ 0 ];
    let game = server.games[ gameId ];
    T.assertEqual( game.controller.game.map.length, 4, "the game has its own options" );
    let client = join( server );
    T.assertEqual( client.messages[0].gameId, gameId, "the next player joins the game prepared by the host" );
    terminal.execute( "cheat " + gameId.slice( 0, 8 ) + " nofogofwar on" );
    T.assertEqual( client.getLast().cheats.NoFogOfWar, true, "the cheat is on" );
    terminal.execute( "kick " + gameId.slice( 0, 8 ) + " p1" );
    T.assert( client.closeReason, "the player has been kicked" );
    terminal.execute( "replace " + gameId + " p1" );
    T.assertEqual( game.controller.game.players.p1.type, "Aggressive", "a computer player has taken the place of a player" );
    [ "replace", "replace " + gameId + " p1", "cheat", "cheat " + gameId + " Unknown on", "cheat " + gameId + " NoFogOfWar", "kick " + gameId + " p9", "end", "end x", "unknown", "new customGames=true" ].forEach( function( line ) {
        lines = [];
        terminal.execute( line );
        T.assertEqual( lines.length, 1, "\"" + line + "\" explains what is wrong" );
    } );
    terminal.execute( "end " + gameId );
    T.assertEqual( Object.keys( server.games ).length, 0, "the game is erased" );
    terminal.execute( "clear" );
    T.assertEqual( lines.length, 0, "the screen is clear" );
    [ "help", "settings", "games", "recordings", "" ].forEach( function( line ) { terminal.execute( line ); } );
    T.assertEqual( lines.length, ServerTerminal.HELP.length + Object.keys( GameSettings.Option ).length + 2, "the other commands print something" );
} );

// BOTS TESTS (bots.js) //

function getBotCommands( type, units, holeCells ) { // Gets the commands of a new bot during its first round //
    let bot = new Bot( type, 1, { mapConfig: { length: 6, shape: MapShape.Hexagon, diameter: 11, degreesOfFreedom: MapDegreesOfFreedom.Six }, holeCells: holeCells || [] } );
    return bot.getCommands( { visibleUnits: units, visibleHoles: [], events: [] } );
}

T.test( "Bot — attackers go for the closest enemy", function() {
    let units = [
        { unitId: "A", x: 0, y: 0, isFriendly: true, sight: 2, revealedCells: [] },
        { unitId: "far", x: 2, y: 0, isFriendly: false },
        { unitId: "near", x: 0, y: 1, isFriendly: false }
    ];
    [ Bot.Type.Defensive, Bot.Type.Aggressive, Bot.Type.Hunter ].forEach( function( type ) {
        let commands = getBotCommands( type, units );
        T.assertEqual( commands.length, 1, type + " commands its own unit only" );
        T.assertArrayEqual( [ commands[0].targetX, commands[0].targetY ], [ 0, 1 ], type + " attacks the adjacent enemy" );
    } );
    T.assertEqual( getBotCommands( Bot.Type.Defensive, units.slice( 0, 2 ) ).length, 0, "Defensive ignores the enemies that are not adjacent" );
    T.assertEqual( getBotCommands( Bot.Type.Aggressive, units.slice( 0, 2 ) ).length, 1, "Aggressive goes for any visible enemy" );
} );

T.test( "Bot — each unit reacts only to what it sees by itself", function() {
    let units = [
        { unitId: "A", x: 0, y: 0, isFriendly: true, sight: 2, revealedCells: [] },
        { unitId: "enemy", x: 4, y: 0, isFriendly: false }
    ];
    T.assertEqual( getBotCommands( Bot.Type.Aggressive, units ).length, 0, "the enemy is too far" );
} );

T.test( "Bot — Solitary flees in the opposite direction", function() {
    let commands = getBotCommands( Bot.Type.Solitary, [ { unitId: "A", x: 0, y: 0, isFriendly: true, sight: 2, revealedCells: [] }, { unitId: "enemy", x: 1, y: 0, isFriendly: false } ] );
    let target = commands[ 0 ];
    T.assert( getDistance( target.targetX, target.targetY, 1, 0, 6, MapShape.Hexagon ) === 2, "it steps away from the enemy" );
} );

T.test( "Bot — Marching keeps its direction, turns around holes, and passes the direction on", function() {
    let bot = new Bot( Bot.Type.Marching, 1, { mapConfig: { length: 6, shape: MapShape.Hexagon, diameter: 11, degreesOfFreedom: MapDegreesOfFreedom.Six }, holeCells: [ "3,0" ] } );
    bot.headings = { "A": 1 }; /* east */
    let commands = bot.getCommands( { visibleUnits: [ { unitId: "A", x: 1, y: 0, isFriendly: true, sight: 2, revealedCells: [] } ], visibleHoles: [], events: [] } );
    T.assertArrayEqual( [ commands[0].targetX, commands[0].targetY ], [ 2, 0 ], "it keeps going east" );

    // The next cell is a hole. In the meanwhile, a unit has been captured //
    commands = bot.getCommands( {
        visibleUnits: [ { unitId: "A", x: 2, y: 0, isFriendly: true, sight: 2, revealedCells: [] }, { unitId: "B", x: -2, y: 0, isFriendly: true, sight: 2, revealedCells: [] } ],
        visibleHoles: [],
        events: [ { eventType: GameEvent.Type.Converted, unitId: "B", attackerUnitId: "A" } ]
    } );
    T.assert( Bot.getTurnsNumber( bot.headings.A, 1 ) === 1, "it turns by one sextant to avoid the hole" );
    T.assertArrayEqual( [ commands[1].targetX, commands[1].targetY ], [ -1, 0 ], "the captured unit goes east" );
} );

T.test( "NeuralNetwork — the outputs go through all the layers", function() {
    function encode( numbers ) { return btoa( String.fromCharCode( ...new Uint8Array( new Float32Array( numbers ).buffer ) ) ); }
    let network = new NeuralNetwork( [
        { inputs: 2, outputs: 3, weights: encode( [ 1, 2, 3, 4, -1, -1 ] ), biases: encode( [ 0, 1, 0 ] ) },
        { inputs: 3, outputs: 2, weights: encode( [ 1, 0, 5, -1, 1, 5 ] ), biases: encode( [ 0.5, 0 ] ) }
    ] );
    /* The first layer gives 5, 12, -3: the last one becomes zero */
    T.assertArrayEqual( network.getOutputs( [ 1, 2 ] ), [ 5.5, 7 ], "the negative values of the first layer are ignored, but not those of the last one" );

    let probabilities = NeuralNetwork.getProbabilities( [ 1000, 1000, -1000 ] );
    T.assertArrayEqual( probabilities, [ 0.5, 0.5, 0 ], "large outputs do not overflow" );
} );

T.test( "Bot — Trained observes what the model has learnt to read", function() {
    let bot = new Bot( Bot.Type.Trained, 1, { mapConfig: { length: 6, shape: MapShape.Hexagon, diameter: 11, degreesOfFreedom: MapDegreesOfFreedom.Six }, holeCells: [ "1,0", "2,0", "2,-1", "1,1" ] } );
    let unit = { unitId: "A", x: 0, y: 0, isFriendly: true, sight: 2, revealedCells: [] };
    bot.getCommands( {
        visibleUnits: [
            unit,
            { unitId: "friend", x: 0, y: -1, isFriendly: true, sight: 2, revealedCells: [] },
            { unitId: "enemy", x: 0, y: 2, isFriendly: false, direction: "west" },
            { unitId: "far", x: 0, y: 4, isFriendly: false, direction: "west" }
        ],
        visibleHoles: [],
        events: [
            { unitId: "A", toX: 0, toY: 0, direction: "south-east" },
            { unitId: "friend", toX: 0, toY: -2, direction: "south-west" },
            { unitId: "enemy", toX: 0, toY: 1, direction: "south-west" },
            { unitId: "far", toX: -1, toY: 2, direction: "south-west" }
        ]
    } );
    let observation = bot.getObservation( unit );
    let layer = bot.network.layers[ 0 ];
    T.assert( observation.length >= layer.inputs, "the network accepts the observation" );
    T.assertEqual( bot.network.layers[ bot.network.layers.length - 1 ].outputs, 7, "the network chooses either to hold or one of the six headings" );

    function getCell( index ) { return observation.slice( 7 * index, 7 * index + 7 ).join( "" ); } /* empty, friend, enemy, hole, fog, friendly target, enemy target */
    T.assertEqual( getCell( 0 ), "0100010", "its own cell" );
    T.assertEqual( getCell( 1 ), "1000001", "an empty cell targeted by an enemy" );
    T.assertEqual( getCell( 2 ), "0001000", "a hole" );
    T.assertEqual( getCell( 4 ), "0100000", "a friendly unit" );
    T.assertEqual( getCell( 7 ), "1000000", "the unit cannot see the enemy that targets this cell" );
    T.assertEqual( getCell( 8 ), "0010000", "an enemy" );
    T.assertEqual( getCell( 14 ), "1000010", "an empty cell targeted by a friendly unit" );
    T.assertEqual( observation.slice( 133, 140 ).join( "" ), "0001000", "its last step went south-east" );
    T.assertEqual( observation.length, 140 + 6*19, "then there are the directions of the units in sight" );
    T.assertEqual( observation.slice( 140 + 6*8, 140 + 6*9 ).join( "" ), "000010", "the enemy looks west" );
    T.assertEqual( observation.slice( 140 ).filter( function( number ) { return number === 1; } ).length, 1, "nobody else has a direction" );
    T.assertArrayEqual( bot.network.getOutputs( observation ), bot.network.getOutputs( observation.slice( 0, layer.inputs ) ), "the network ignores what it has not learnt" );

    // The observation continues beyond the edges of the map //
    let cellIds = bot.getObservedCellIds( { x: 5, y: 0 } );
    T.assertEqual( new Set( cellIds ).size, 19, "nineteen different cells" );
    T.assert( cellIds.every( function( cellId ) {
        let coords = cellId.split( "," ).map( Number );
        return isValidCanonicalPosition( coords[ 0 ], coords[ 1 ], 6, MapShape.Hexagon ) && getDistance( 5, 0, coords[ 0 ], coords[ 1 ], 6, MapShape.Hexagon ) <= 2;
    } ), "all of them are inside the map, and up to two steps away" );
} );

T.test( "Bot — Trained follows the network, but never into a hole", function() {
    let bot = new Bot( Bot.Type.Trained, 1, { mapConfig: { length: 6, shape: MapShape.Hexagon, diameter: 11, degreesOfFreedom: MapDegreesOfFreedom.Six }, holeCells: [ "1,-1" ] } );
    function getCommandsOfAction( action ) { // Gets the commands of the bot when its network is sure about some action //
        bot.network = { getOutputs: function() { return [ 0, 1, 2, 3, 4, 5, 6 ].map( function( index ) { return index === action ? 1000 : 0; } ); } };
        return bot.getCommands( { visibleUnits: [ { unitId: "A", x: 0, y: 0, isFriendly: true, sight: 2, revealedCells: [] } ], visibleHoles: [], events: [] } );
    }
    T.assertEqual( getCommandsOfAction( 0 ).length, 0, "the first action is to hold" );
    T.assertArrayEqual( [ getCommandsOfAction( 1 )[0].targetX, getCommandsOfAction( 1 )[0].targetY ], [ 0, 1 ], "the second action goes north-east" );
    T.assertArrayEqual( [ getCommandsOfAction( 6 )[0].targetX, getCommandsOfAction( 6 )[0].targetY ], [ -1, 1 ], "the last action goes north-west" );
    T.assertEqual( getCommandsOfAction( 3 ).length, 0, "it holds in front of a hole" );
} );

// RULES AND TRAINING TESTS //

T.test( "Rule — the rules are read from a text, and refused if they are not valid", function() {
    let grantAll = "round => { for ( let id in round.intents ) round.intents[ id ].deniedBy( 'MovementBlock' ); }";
    let rules = Rule.read( "const gameRules = [ new Sight( 'Two steps', () => 2 ), new Rule( 'Nobody moves', " + grantAll + " ) ];" );
    T.assertEqual( rules.length, 2, "the rules are valid" );
    T.assert( Rule.getFingerprint( rules ) !== Rule.getFingerprint( gameRules ), "different rules have different fingerprints" );
    T.assertEqual( Rule.getFingerprint( gameRules ), Rule.getFingerprint( [ ...gameRules ] ), "the same rules have the same fingerprint" );

    function isRefused( text ) {
        let assert = console.assert;
        console.assert = function() {}; /* the wrong rules leave a trace in the console */
        try {
            Rule.read( text );
            return false;
        } catch ( e ) {
            return true;
        } finally {
            console.assert = assert;
        }
    }
    T.assert( isRefused( "const gameRules = [" ), "wrong syntax" );
    T.assert( isRefused( "const gameRules = [];" ), "no rules" );
    T.assert( isRefused( "const gameRules = [ function() {} ];" ), "something else" );
    T.assert( isRefused( "const gameRules = [ new Sight( 'Two steps', () => 2 ), new Rule( 'Nothing', round => {} ) ];" ), "some intents are left undecided" );
    T.assert( isRefused( "const gameRules = [ new Sight( 'Two steps', () => 2 ), new Rule( 'Mistake', round => round.mistake() ) ];" ), "a mistake in the code" );
} );

T.test( "GameServer — the rules change while a game is in progress, and the recording says so", function() {
    let server = createTestServer( "record=true players=Human,Passive pattern=Empty" );
    let archive = createFakeArchive();
    server = new GameServer( server.settings, function() {}, archive );
    let client = join( server );
    let unit = client.messages[ 0 ].initialState.visibleUnits.find( function( unit ) { return unit.isFriendly; } );
    let march = [ new Command( unit.unitId, "March", null, null, 1, 0 ) ];
    client.submit( march );
    T.assertEqual( client.getLast().events.find( function( event ) { return event.unitId === unit.unitId; } ).eventType, GameEvent.Type.Moved, "the unit moves" );

    server.changeRules( "const gameRules = [ new Sight( 'Two steps', () => 2 ), new Rule( 'Nobody moves', round => { for ( let id in round.intents ) round.intents[ id ].deniedBy( 'MovementBlock' ); } ) ];" );
    client.submit( march );
    T.assertEqual( client.getLast().events.find( function( event ) { return event.unitId === unit.unitId; } ).eventType, GameEvent.Type.DeniedBlock, "the unit does not move anymore" );
    client.submit( march );

    let gameId = client.messages[ 0 ].gameId;
    archive.read( gameId, function( text ) {
        let records = text.split( "\n" ).map( JSON.parse );
        T.assertEqual( records[ 0 ].config.rules, Rule.getFingerprint( gameRules ), "the recording starts with the rules of the game" );
        T.assertEqual( records.slice( 1 ).map( function( record ) { return record.rules || "same"; } ).join(), [ "same", Rule.getFingerprint( server.rules ), "same" ].join(), "the round when they changed is recorded" );
    } );
    T.assertEqual( join( server ).messages[ 0 ].type, "GameInit", "the next games start" );
    T.assert( Object.values( server.games ).every( function( game ) { return game.controller.game.rules === server.rules; } ), "all the games have the new rules" );
} );

function getRulesWithSight( getSteps ) { // Gets the rules of the game with another sight //
    return [ new Sight( "Test", getSteps ), ...gameRules.filter( function( rule ) { return rule instanceof Rule; } ) ];
}
function getStepsOfWatcher( unit, intent ) { // Whoever holds sees far, whoever moves sees less, and whoever was stopped or has just been captured sees nothing //
    if ( !intent || intent.outcome === Intent.Outcome.Denied ) return 0;
    return intent.action === Intent.Action.Hold ? 3 : 1;
}

T.test( "GameBatch — the observations are the same as those of a trained player", function() {
    [ "shape=Hexagon", "shape=Hexagon carvings=3", "shape=Hexagon unknownHoles=false dof=Four", "shape=Hexagon mirroredViews=true dof=Three", "shape=Rhombus mirroredViews=true dof=Five length=4", "shape=Square length=3",
      "shape=Hexagon front=3 turn=1 mirroredViews=true", "shape=Rhombus front=1 mirroredViews=true dof=Five length=4" ].forEach( function( line ) {
        let playersNumber = line.includes( "Hexagon" ) ? 3 : 2;
        let settings = new GameSettings().getCopyWith( { length: "5", ...GameSettings.parse( line ), players: Array( playersNumber ).fill( "External" ).join() } );
        let differencesNumber = 0, observationsNumber = 0, directionsNumber = 0;
        let rulesOfGames = [ gameRules, gameRules, getRulesWithSight( function() { return 0; } ), getRulesWithSight( getStepsOfWatcher ) ];
        for ( let seed = 1; seed <= 4; ++seed ) {
            let controller = new ServerController( function() {} );
            controller.startGame( { ...settings.getGameConfig(), seed: seed, rules: rulesOfGames[ seed - 1 ] } );
            let rng = new SeededRandom( seed );
            let players = controller.remotePlayerIds.map( function( playerId, index ) {
                return new BatchPlayer( controller.game.players[ playerId ], index, controller.areAllHolesKnown( playerId ) );
            } );
            let bots = players.map( function( player ) { return new Bot( Bot.Type.Trained, 1, controller.buildGameInit( player.gamer.id ) ); } );
            for ( let i = 0; i < 25 && !controller.isOver(); ++i ) {
                players.forEach( function( player, index ) {
                    if ( !player.isPlaying() ) return;
                    let result = controller.buildRoundResult( player.gamer.id, true );
                    let friendlyTargets = player.getFriendlyTargets( controller.game.lastRound );
                    bots[ index ].getCommands( result );
                    result.visibleUnits.filter( function( unit ) { return unit.isFriendly; } ).forEach( function( unit ) {
                        let observation = new Uint8Array( GameBatch.OBSERVATION_SIZE + GameBatch.DIRECTIONS_SIZE );
                        player.observe( controller.game.units[ unit.unitId ], controller.game.lastRound, friendlyTargets, observation, 0, true );
                        ++observationsNumber;
                        directionsNumber += observation.subarray( GameBatch.OBSERVATION_SIZE ).reduce( function( sum, number ) { return sum + number; }, 0 );
                        if ( observation.join() !== bots[ index ].getObservation( unit ).join() ) ++differencesNumber;
                    } );
                    for ( let unitId in player.gamer.units ) {
                        let cells = player.gamer.units[ unitId ].getSelectableCells();
                        player.gamer.units[ unitId ].setTargetIntent( cells[ Math.floor( rng.next()*cells.length ) ] );
                    }
                } );
                controller.playNextRound();
            }
        }
        T.assert( observationsNumber > 100, line + ": there is something to compare" );
        T.assertEqual( differencesNumber, 0, line + ": no difference out of " + observationsNumber );
        T.assertEqual( directionsNumber > 0, line.includes( "front" ), line + ": the directions are known only if the units have one" );
    } );
} );

T.test( "GameBatch — the actions go where a trained player would go", function() {
    let settings = new GameSettings().getCopyWith( { length: "5", players: "External,External,External", mirroredViews: "true", dof: "Four" } );
    let controller = new ServerController( function() {} );
    controller.startGame( { ...settings.getGameConfig(), seed: 3 } );
    let map = controller.game.map;
    controller.remotePlayerIds.forEach( function( playerId, index ) {
        let gamer = controller.game.players[ playerId ];
        let player = new BatchPlayer( gamer, index, true );
        for ( let heading = 0; heading < 6; ++heading ) {
            let offset = Bot.observedOffsets[ heading ]; /* the first cell of each player is the origin of its coordinates */
            let globalCoords = localToGlobal( offset[ 0 ], offset[ 1 ], gamer, map.length, map.shape );
            T.assertEqual( player.getAdjacentCell( Object.values( gamer.units )[ 0 ], heading ).id, map.getCell( globalCoords[ 0 ], globalCoords[ 1 ] ).id, playerId + ", heading " + heading );
        }
    } );
} );

T.test( "GameBatch — games that start from a chosen position", function() {
    function createBatch( positions, line = "players=External,External" ) {
        return new GameBatch( new GameSettings().getCopyWith( { seed: "0", ...GameSettings.parse( line ) } ), 3, 50, gameRules, createFakeArchive(), positions );
    }
    function createPosition( units, holeCells ) {
        return { type: "header", config: { length: 4, shape: "Hexagon", degreesOfFreedom: "hexagonal" }, holeCells: holeCells, units: units.map( function( unit ) { return { x: unit[ 0 ], y: unit[ 1 ], playerId: unit[ 2 ] }; } ) };
    }

    // Two positions: an attack with one more unit behind it, and a hole between two units //
    let text = [ createPosition( [ [ 0, 0, "p1" ], [ -1, 0, "p1" ], [ 1, 0, "p2" ] ], [] ), createPosition( [ [ 0, 0, "p1" ], [ 2, 0, "p2" ] ], [ [ 1, 0 ] ] ), { type: "round" } ].map( function( record ) { return JSON.stringify( record ); } ).join( "\n" );
    let positions = GameBatch.readPositions( text + "\n" );
    T.assertEqual( positions.length, 2, "the rounds are ignored" );
    let batch = createBatch( positions );
    let state = batch.getState();
    T.assertEqual( state.gameIndexes.join(), "0,0,0,1,1,2,2,2", "each game takes the next position, then they start again" );
    T.assertEqual( state.playerIndexes.join(), "0,0,1,0,1,0,0,1", "the owners are those of the position" );
    T.assertEqual( state.observations[ 7*2 + 2 ], 1, "the first unit sees an enemy at its east" );
    T.assertEqual( state.observations[ 3*GameBatch.OBSERVATION_SIZE + 7*2 + 3 ], 1, "in the second game there is a hole instead" );
    batch.play( new Uint8Array( [ 2, 0, 0, 0, 0, 0, 0, 0 ] ) );
    T.assertEqual( batch.getState().outcomes.join(), "1,0,0", "the first game is over, because no enemy is left" );

    // A unit that must turn before it can attack //
    let position = createPosition( [ [ 0, 0, "p1" ], [ 1, 0, "p2" ] ], [] );
    position.units[ 0 ].direction = Step.Direction.West;
    batch = createBatch( [ position ], "players=External,External front=3" );
    T.assertEqual( batch.getState().observations.length, 6*batch.observationSize, "the observations contain the directions too" );
    batch.play( new Uint8Array( [ 2, 0, 2, 0, 2, 0 ] ) );
    T.assertEqual( batch.getState().areTurning.join(), "1,0,1,0,1,0", "the first unit has spent the round to turn" );
    batch.play( new Uint8Array( [ 2, 0, 2, 0, 2, 0 ] ) );
    T.assertEqual( batch.getState().outcomes.join(), "1,1,1", "then it captures the enemy" );

    // Mistakes //
    function getError( action ) {
        try { action(); } catch ( e ) { return e.message; }
        return "";
    }
    T.assert( getError( function() { GameBatch.readPositions( "" ); } ).includes( "no positions" ), "an empty file" );
    T.assert( getError( function() { createBatch( [ positions[ 0 ], createPosition( [ [ 0, 0, "p1" ], [ 0, 0, "p2" ] ], [] ) ] ); } ).includes( "number 2" ), "two units in the same cell" );
    T.assert( getError( function() { createBatch( [ createPosition( [ [ 1, 0, "p1" ] ], [ [ 1, 0 ] ] ) ] ); } ).includes( "not free" ), "a unit in a hole" );
    T.assert( getError( function() { createBatch( [ createPosition( [ [ 9, 0, "p1" ] ], [] ) ] ); } ).includes( "no cell" ), "a unit out of the map" );
    T.assert( getError( function() { createBatch( [ createPosition( [ [ 0, 0, "p7" ] ], [] ) ] ); } ).includes( "no player" ), "a unit of nobody" );
    T.assert( getError( function() { createBatch( [ { ...positions[ 0 ], players: [ {} ] } ] ); } ).includes( "number of players" ), "another number of players" );
} );

T.test( "GameBatch — a recording is a valid position", function() {
    let controller = new ServerController( function() {} );
    controller.startGame( { ...new GameSettings().getCopyWith( { players: "External,External,External", dof: "Four", carvings: "2" } ).getGameConfig(), seed: 7 } );
    let header = controller.buildHeaderRecord();
    let copy = new ServerController( function() {} );
    copy.startGame( { ...new GameSettings().getCopyWith( { players: "External,External,External" } ).getGameConfig(), seed: 8, position: JSON.parse( JSON.stringify( header ) ) } );
    let copyHeader = copy.buildHeaderRecord();
    T.assertEqual( JSON.stringify( copyHeader.holeCells ), JSON.stringify( header.holeCells ), "same holes" );
    function getPlaces( header ) { return header.units.map( function( unit ) { return [ unit.x, unit.y, unit.playerId ].join(); } ).join( " " ); }
    T.assertEqual( getPlaces( copyHeader ), getPlaces( header ), "same units, in the same order" );
    T.assertEqual( copyHeader.config.degreesOfFreedom, header.config.degreesOfFreedom, "same map" );
} );

T.test( "GameBatch — many games at once, each one replaced when it ends", function() {
    let archive = createFakeArchive();
    function createBatch( line, maxRounds ) {
        return new GameBatch( new GameSettings().getCopyWith( { length: "4", seed: "5", ...GameSettings.parse( line ) } ), 3, maxRounds, gameRules, archive );
    }
    let batch = createBatch( "players=External,External", 4 );
    let state = batch.getState();
    T.assertEqual( batch.getDescription().playersNumber, 2, "two players" );
    T.assertEqual( state.gameIndexes.join(), "0,0,1,1,2,2", "at the start, each player has one unit" );
    T.assertEqual( state.playerIndexes.join(), "0,1,0,1,0,1", "the units are sorted by player" );
    T.assertEqual( state.unitCounts.join(), "1,1,1,1,1,1", "number of units" );
    for ( let i = 1; i <= 4; ++i ) {
        batch.play( new Uint8Array( batch.getState().gameIndexes.length ) );
        T.assertEqual( batch.getState().outcomes.join(), i < 4 ? "0,0,0" : "2,2,2", "round " + i );
    }
    T.assertEqual( archive.getRecordings().length, 0, "nothing is recorded" );

    let hasFailed = false;
    try { batch.play( [ 0 ] ); } catch ( e ) { hasFailed = true; }
    T.assert( hasFailed, "each unit needs an action" );

    // Against a computer player that does nothing, on a map without neutral units, whoever arrives first wins //
    batch = createBatch( "players=External,Aggressive pattern=Empty record=true", 60 );
    let rng = new SeededRandom( 1 );
    let resultsNumber = 0;
    for ( let i = 0; i < 300 && resultsNumber < 3; ++i ) {
        let actions = batch.getState().gameIndexes.map( function() { return Math.floor( rng.next()*7 ); } );
        batch.play( actions );
        state = batch.getState();
        state.outcomes.forEach( function( outcome, index ) {
            if ( outcome !== GameBatch.Outcome.Over ) return;
            ++resultsNumber;
            T.assert( state.results[ index ] !== GameBatch.Result.Playing, "the player has either won or lost" );
            T.assertEqual( state.unitCounts[ index ], state.results[ index ] === GameBatch.Result.Victory ? 2 : 0, "all the units, or none" );
            T.assertEqual( Array.from( state.gameIndexes ).filter( function( gameIndex ) { return gameIndex === index; } ).length, 1, "another game has started" );
        } );
    }
    T.assertEqual( resultsNumber, 3, "some games are over" );
    T.assert( archive.getRecordings().length > 3, "each game has its recording" );
} );

T.test( "ServerController — a trained player depends on the seed only", function() {
    function getUnitsAfterSomeRounds() {
        let ctrl = new ServerController( captureMessage );
        ctrl.startGame( {
            players: [ { name: "One", type: Gamer.Type.Trained }, { name: "Two", type: Gamer.Type.Passive } ],
            mapConfig: { length: 5, shape: Map.Shape.Hexagon, degreesOfFreedom: Map.DegreesOfFreedom.Six },
            seed: 7
        } );
        let initialUnits = JSON.stringify( ctrl.buildUnitRecords() );
        for ( let i = 0; i < 15; ++i ) ctrl.playNextRound();
        let units = JSON.stringify( ctrl.buildUnitRecords() );
        T.assert( units !== initialUnits, "the units move" );
        return units;
    }
    T.assertEqual( getUnitsAfterSomeRounds(), getUnitsAfterSomeRounds(), "the same seed gives the same game" );
} );

T.test( "ServerController — bots play by the same rules as the other players", function() {
    resetCapturedMessages();
    Gamer.counter = 0;
    let ctrl = new ServerController( captureMessage );
    ctrl.startGame( { ...createTestSettings( 3 ), cheats: { NoFogOfWar: true, ShowIntents: true } } );
    let botId = Object.keys( ctrl.bots )[ 0 ];
    let botGamer = ctrl.game.players[ botId ];
    let visibleCells = botGamer.getVisibleCellsMap();
    let visibleUnits = ctrl.buildRoundResult( botId, true ).visibleUnits;
    T.assertEqual( Object.keys( ctrl.bots ).length, 1, "there is only one bot" );
    T.assert( visibleUnits.every( function( unit ) { return visibleCells[ ctrl.game.units[ unit.unitId ].currentCell.id ]; } ), "bots cannot see through the fog, even if the human player cheats" );
    T.assert( visibleUnits.every( function( unit ) { return unit.isFriendly || unit.currentIntentDirection === null; } ), "bots cannot see the intents of the other players" );
    T.assertEqual( capturedMessages.length, 1, "the messages for the bots are not sent to the human player" );
} );

// VISIBILITY TESTS //

T.test( "GameEvent — a player knows only what is in sight, and how its own units are lost", function() {
    function createEvent( eventType, unitId, previousPlayerId, attackerUnitId ) {
        let event = new GameEvent( eventType, { unitId: unitId, fromX: 0, fromY: 0, toX: 1, toY: 0, direction: "east" } );
        event.previousPlayerId = previousPlayerId || null;
        event.attackerUnitId = attackerUnitId || null;
        return event;
    }
    let events = [
        createEvent( GameEvent.Type.Moved, "seen" ),
        createEvent( GameEvent.Type.Moved, "unseen" ),
        createEvent( GameEvent.Type.Converted, "lost", "p1", "unseen" ),
        createEvent( GameEvent.Type.Converted, "converted", "p2", "unseen" )
    ];
    let knownEvents = GameEvent.getKnownEvents( events, "p1", { "seen": true, "converted": true } );
    T.assertEqual( knownEvents.map( function( event ) { return event.unitId; } ).join(), "seen,lost,converted", "nothing is known about the unseen unit" );
    T.assertEqual( knownEvents[1].attackerUnitId, "unseen", "FAIRNESS: the attacker of a lost unit is known" );
    T.assertEqual( knownEvents[2].attackerUnitId, null, "ZERO-KNOWLEDGE: the unseen attacker of another unit is not known" );
    T.assertEqual( knownEvents[2].direction, null, "its direction is not known" );
    T.assertArrayEqual( [ knownEvents[2].fromX, knownEvents[2].fromY ], [ 1, 0 ], "its position is not known" );
    T.assertEqual( events[3].attackerUnitId, "unseen", "the original event does not change" );
} );

T.test( "Ghosts — neutral units are remembered until their cell is in sight again", function() {
    let neutralUnit = { unitId: "N", cellId: "1,0", faction: Faction.Neutral };
    let enemyUnit = { unitId: "E", cellId: "0,1", faction: Faction.FirstEnemy };
    let ghosts = getUpdatedGhosts( {}, { "1,0": true, "0,1": true }, [ neutralUnit, enemyUnit ] );
    T.assertEqual( JSON.stringify( ghosts ), '{"1,0":"N"}', "only the neutral unit is remembered" );
    T.assertEqual( JSON.stringify( getUpdatedGhosts( ghosts, {}, [] ) ), '{"1,0":"N"}', "it is still remembered when out of sight" );
    T.assertEqual( JSON.stringify( getUpdatedGhosts( ghosts, { "1,0": true }, [] ) ), "{}", "it is forgotten if its cell is empty" );
    T.assertEqual( JSON.stringify( getUpdatedGhosts( ghosts, { "5,0": true }, [ { unitId: "N", cellId: "5,0", faction: Faction.FirstEnemy } ] ) ), "{}", "it is forgotten if it is seen elsewhere" );
} );

T.test( "Cell — holes are in sight up to two steps away, unless they are behind another hole", function() {
    let map = new Map( 6, Map.Shape.Hexagon, Map.DegreesOfFreedom.Six );
    [ [1,0], [2,0], [-2,0], [3,0] ].forEach( function( coords ) { map.getCell( coords[0], coords[1] ).isHole = true; } );
    let visibleHoleIds = map.getCell( 0, 0 ).getVisibleHoles( 2 ).map( function( hole ) { return hole.id; } ).sort();
    T.assertArrayEqual( visibleHoleIds, [ "-2,0", "1,0" ], "the hole behind another one is not in sight, and neither is the one three steps away" );
} );

T.test( "ServerController — unknown holes are discovered by exploring the map", function() {
    function createController( unknownHoles, cheats ) {
        let settings = createTestSettings( 3 );
        settings.mapConfig = { length: 9, shape: MapShape.Hexagon, degreesOfFreedom: MapDegreesOfFreedom.Four };
        resetCapturedMessages();
        Gamer.counter = 0;
        let ctrl = new ServerController( captureMessage );
        ctrl.startGame( { ...settings, unknownHoles: unknownHoles, cheats: cheats || {} } );
        return ctrl;
    }
    let ctrl = createController( false );
    let totalHoles = Object.values( ctrl.game.map.cells ).filter( function( cell ) { return cell.isHole; } ).length;
    T.assertEqual( capturedMessages[0].holeCells.length, totalHoles, "all the holes are known by default" );
    createController( true, { NoFogOfWar: true } );
    T.assertEqual( capturedMessages[0].holeCells.length, totalHoles, "all the holes are known without fog" );

    ctrl = createController( true );
    let gameInit = capturedMessages[0];
    T.assert( gameInit.holeCells.length > 0 && gameInit.holeCells.length < totalHoles, "some holes are not known yet" );
    T.assertArrayEqual( [ ...gameInit.holeCells ].sort(), [ ...gameInit.initialState.visibleHoles ].sort(), "at the start, only the holes in sight are known" );

    // Explore the map for some rounds, and remember all the holes in sight //
    let explorer = new Bot( Bot.Type.Marching, 1, gameInit );
    let roundResult = gameInit.initialState;
    let knownHoles = new Set( gameInit.holeCells );
    for ( let i = 0; i < 10; ++i ) {
        ctrl.handleSubmitCommands( { playerId: gameInit.playerId, commands: explorer.getCommands( roundResult ) } );
        roundResult = capturedMessages.filter( function( message ) { return message.type === "RoundResult"; } ).pop();
        roundResult.visibleHoles.forEach( function( cellId ) { knownHoles.add( cellId ); } );
    }
    T.assert( knownHoles.size > gameInit.holeCells.length, "more holes have been discovered" );
    T.assertArrayEqual( [ ...ctrl.buildGameInit( gameInit.playerId ).holeCells ].sort(), [ ...knownHoles ].sort(), "a resumed game starts with all the holes discovered so far" );
} );

T.test( "Position — holes are not shown outside the map", function() {
    let board = new Board( { length: 6, shape: MapShape.Hexagon, diameter: 11, degreesOfFreedom: MapDegreesOfFreedom.Six } );
    let position = new Position( board, "8,0", 8, 0 );
    board.holeCells = { [ position.cellId ]: true };
    position.updateType();
    T.assertEqual( position.type, Position.Type.External, "the copy of a hole outside the map is hidden" );
} );

T.test( "Position — it becomes a hole when the player discovers it", function() {
    let board = new Board( { length: 6, shape: MapShape.Hexagon, diameter: 11, degreesOfFreedom: MapDegreesOfFreedom.Six } );
    let position = new Position( board, "6,-3", 6, -3 );
    let element = document.createElement( "label" );
    element.className = position.type;
    position.renderType( element );
    T.assertEqual( element.className, "is-border", "nothing changes if there is no hole" );
    board.holeCells = { [ position.cellId ]: true };
    T.assertEqual( position.renderType( element ), true, "the hole has just been discovered" );
    T.assertEqual( position.renderType( element ), false, "a hole is discovered only once" );
    T.assertEqual( element.className, "is-hole", "the border becomes a hole" );
    board.holeCells = {};
    position.renderType( element );
    T.assertEqual( element.className, "is-border", "a replay can go back in time" );
} );

T.test( "ServerController — each player may have a mirrored view, and its commands are translated accordingly", function() {
    let mirroredPlayers = 0, unexpectedMirrors = 0, errors = 0;
    for ( let seed = 1; seed <= 30; ++seed ) { /* The option is active for the first 20 games only */
        resetCapturedMessages();
        Gamer.counter = 0;
        let ctrl = new ServerController( captureMessage );
        ctrl.startGame( { ...createTestSettings( seed ), mirroredViews: seed <= 20 } );
        let gameInit = capturedMessages[0];
        let gamer = ctrl.game.players[ gameInit.playerId ];
        if ( gamer.isMirrored ) ++mirroredPlayers;
        if ( gamer.isMirrored && seed > 20 ) ++unexpectedMirrors;
        if ( ( gameInit.mapConfig.shape === MapShape.MirroredHexagon ) !== gamer.isMirrored ) ++errors;

        // Go to the first free cell in sight, both by moving and by marching //
        let unitId = Object.keys( gamer.units )[ 0 ];
        let increment = [ [0,1], [1,0], [1,-1], [0,-1], [-1,0], [-1,1] ].find( function( increment ) { return gameInit.initialState.visibleCells.includes( increment.toString() ); } );
        [ { commandType: "Move", targetX: increment[0], targetY: increment[1] }, { commandType: "March", directionX: increment[0], directionY: increment[1] } ].forEach( function( command ) {
            ctrl.applyCommands( gamer.id, gamer, [ { unitId: unitId, ...command } ] );
            let nextCell = gamer.units[ unitId ].currentIntent.step.nextCell;
            let localCoords = globalToLocal( nextCell.x, nextCell.y, gamer, 5, MapShape.Hexagon );
            if ( localCoords.toString() !== increment.toString() ) ++errors;
        } );
    }
    T.assert( mirroredPlayers > 0 && mirroredPlayers < 20, "only some players have a mirrored view" );
    T.assertEqual( unexpectedMirrors, 0, "nobody has a mirrored view by default" );
    T.assertEqual( errors, 0, "all the commands are correct" );
} );

T.test( "ServerController — a converted unit is recorded with the intent of its attacker", function() {
    let t = createTestGame();
    let g = t.gamers;
    let unitA = placeUnit( t.game, g[0], 0, 0 );
    let unitB = placeUnit( t.game, g[1], 1, 0 );
    let targetCell = t.game.map.getCell( 2, 0 );
    targetCell.isHole = true;
    unitA.setTargetIntent( targetCell );
    unitB.setHoldIntent();
    t.game.playNextRound();
    let ctrl = new ServerController( captureMessage );
    ctrl.game = t.game;
    let intents = ctrl.buildRoundRecord().intents;
    let intentA = intents.find( function( intent ) { return intent.unitId === unitA.id; } );
    let intentB = intents.find( function( intent ) { return intent.unitId === unitB.id; } );
    T.assert( unitB.currentPlayer === g[0], "B was converted" );
    T.assertEqual( intentA.outcome, Intent.Outcome.Granted, "the intent of A was granted" );
    T.assertEqual( intentB.outcome, Intent.Outcome.Denied, "the intent of B was denied" );
    [ "action", "fromX", "fromY", "toX", "toY", "direction" ].forEach( function( field ) {
        T.assertEqual( intentB[ field ], intentA[ field ], "same " + field + " as the attacker" );
    } );

    // The recording knows what B was trying to do, but the players do not //
    T.assertEqual( intentB.ownIntent.action, Intent.Action.Hold, "B was holding" );
    T.assertEqual( intentB.ownIntent.denyReason, Intent.DenyReason.UnitConversion, "B was denied by its conversion" );
    T.assertEqual( intentA.ownIntent, undefined, "A has nothing to add" );
    T.assert( GameEvent.getEventsOfRound( [], ctrl.buildUnitRecords(), intents ).every( function( event ) { return !( "ownIntent" in event ); } ), "no event mentions it" );

    // The conversions of a round must not leak into the next one //
    t.game.playNextRound();
    intentB = ctrl.buildRoundRecord().intents.find( function( intent ) { return intent.unitId === unitB.id; } );
    T.assertEqual( intentB.action, Intent.Action.Hold, "B holds during the next round" );
    T.assertEqual( intentB.outcome, Intent.Outcome.Granted, "B is not converted anymore" );
    T.assertEqual( intentB.ownIntent, undefined, "nothing to add anymore" );
} );

T.test( "ServerController — the recording of a pincer tells that the way out was closed", function() {
    let t = createTestGame();
    let g = t.gamers;
    let attacker = placeUnit( t.game, g[0], 0, 0 );
    let blocker = placeUnit( t.game, g[0], 2, 1 );
    let prey = placeUnit( t.game, g[1], 1, 0 );
    let exit = t.game.map.getCell( 2, 0 );
    attacker.setTargetIntent( prey.currentCell );
    blocker.setTargetIntent( exit );
    prey.setTargetIntent( exit );
    t.game.playNextRound();
    let ctrl = new ServerController( captureMessage );
    ctrl.game = t.game;
    let intent = ctrl.buildRoundRecord().intents.find( function( intent ) { return intent.unitId === prey.id; } );
    T.assert( prey.currentPlayer === g[0], "the prey was converted" );
    T.assertEqual( [ intent.toX, intent.toY ].join(), "1,0", "it is recorded with the intent of its attacker" );
    T.assertEqual( [ intent.ownIntent.toX, intent.ownIntent.toY ].join(), "2,0", "it was trying to flee" );
    T.assertEqual( intent.ownIntent.denyReason, Intent.DenyReason.MovementBlock, "somebody else was in the way" );
} );

T.test( "Visibility — the cells around a converted unit are visited straightaway", function() {
    let t = createTestGame();
    let g = t.gamers;
    let unitA = placeUnit( t.game, g[0], 0, 0 );
    let unitB = placeUnit( t.game, g[1], 1, 0 );
    unitA.setTargetIntent( unitB.currentCell );
    unitB.setHoldIntent();
    t.game.playNextRound();
    T.assert( unitB.currentCell.getVisibleCells( 2 ).every( function( cell ) { return cell.visitingPlayers[ g[0].id ]; } ), "A's player has visited all the cells seen by B" );
} );

// REPLAY VIEWER TESTS //

function createTestViewer( recording ) { // Creates a replay viewer on some elements that are not in the page. The rendering is not tested here //
    let viewer = new ReplayViewer( ...[ "div", "span", "span", "input", "input" ].map( function( tagName ) { return document.createElement( tagName ); } ) );
    viewer.render = function() {};
    viewer.show( recording );
    return viewer;
}

T.test( "Recording — states and factions of a recorded game", function() {
    let units = [ { id: "u1", x: 0, y: 0, playerId: "p1" }, { id: "u2", x: 1, y: 0, playerId: "p3" } ];
    let players = [ { id: "p1", name: "A" }, { id: "p2", name: "B" }, { id: "p3", name: "Resource" } ];
    let header = { type: "header", config: { length: 5, shape: "Hexagon" }, players: players, units: units };
    let rounds = [ 1, 2 ].map( function( n ) { return { type: "round", n: n, units: units, intents: [ { unitId: "u1", direction: "east" } ] }; } );
    let recording = new Recording( [ header, ...rounds ].map( function( record ) { return JSON.stringify( record ); } ).join( "\n" ) + "\n" );
    T.assertEqual( recording.lastState, 2, "one state for each round, after the start" );
    T.assertEqual( recording.getRoundNumber( 0 ), 0, "round at the start" );
    T.assertEqual( recording.getRoundNumber( 2 ), 2, "last round" );
    T.assertEqual( recording.getNextIntents( 0 ).length, 1, "the next intents are known" );
    T.assertEqual( recording.getNextIntents( 2 ).length, 0, "nobody knows what happens after the end" );
    rounds[ 0 ].intents[ 0 ].ownIntent = { direction: "west" };
    recording = new Recording( [ header, ...rounds ].map( function( record ) { return JSON.stringify( record ); } ).join( "\n" ) );
    T.assertEqual( recording.getNextIntents( 0 )[ 0 ].direction, "west", "a unit about to be converted shows its own intent" );
    T.assertEqual( recording.getNextIntents( 0 )[ 0 ].unitId, "u1", "the intent belongs to the same unit" );
    T.assertEqual( recording.getEvents( 1 )[ 0 ].direction, "east", "after that, the event has the direction of the attacker" );
    T.assertEqual( recording.getFaction( "p1", null ), Faction.Self, "the first player is the default observer" );
    T.assertEqual( recording.getFaction( "p1", players[1] ), Faction.FirstEnemy, "the first player is an enemy of the second one" );
    T.assertEqual( recording.getFaction( "p3", players[1] ), Faction.Neutral, "the last player is neutral" );
    T.assert( unitEmojis.includes( recording.unitLabels.u1 ), "the units without an emoticon get one" );
    [ "", "hello", "[1,2]", JSON.stringify( rounds[0] ) ].forEach( function( text ) {
        let hasFailed = false;
        try { new Recording( text ); } catch ( e ) { hasFailed = true; }
        T.assert( hasFailed, "\"" + text.slice( 0, 10 ) + "\" is not a recording" );
    } );
} );

T.test( "ReplayViewer — it shows exactly what the player could see", function() {
    let rulesOfGames = [ gameRules, gameRules, gameRules, gameRules, getRulesWithSight( function() { return 0; } ), getRulesWithSight( getStepsOfWatcher ) ];
    [ "shape=Hexagon mirroredViews=true front=3", "shape=Hexagon dof=Four", "shape=Rhombus dof=Three front=1 turn=1", "shape=Square dof=Five", "shape=Hexagon carvings=2 front=5", "shape=Hexagon carvings=3" ].forEach( function( line, index ) {
        // Play and record a game //
        let recorder = createFakeRecorder();
        let results = [];
        let ctrl = new ServerController( function( message ) {
            if ( message.type === "GameInit" ) results.push( message.initialState );
            if ( message.type === "RoundResult" ) results.push( message );
        }, recorder );
        ctrl.startGame( { ...new GameSettings().getCopyWith( { players: "Hunter,Human", length: "6", seed: String( index ), ...GameSettings.parse( line ) } ).getGameConfig(), rules: rulesOfGames[ index ] } );
        for ( let i = 0; i < 15 && !ctrl.isOver(); ++i ) {
            let commands = results[ results.length - 1 ].visibleUnits.map( function( unit ) { return { unitId: unit.unitId, commandType: "March", directionX: 1, directionY: i % 2 - 1 }; } );
            ctrl.handleSubmitCommands( { playerId: "p2", commands: commands } );
        }

        // Compare what the player received with what the viewer shows //
        let viewer = createTestViewer( new Recording( recorder.lines.join( "\n" ) ) );
        viewer.setPlayer( "p2" );
        let previousUnitIds = null;
        let getText = function( cellIds ) { return [ ...cellIds ].sort().join( " " ); };
        results.forEach( function( result, state ) {
            viewer.state = state;
            let sight = viewer.getSight( state );
            let memory = viewer.getMemory( state );
            let pieces = viewer.getPiecesByCell( sight, viewer.getEventsByUnit( sight ) );
            T.assertEqual( getText( Object.keys( viewer.getLocalCells( sight.cells ) ) ), getText( result.visibleCells ), line + ": visible cells" );
            T.assertEqual( getText( Object.keys( viewer.getLocalCells( sight.holes ) ) ), getText( result.visibleHoles ), line + ": visible holes" );
            T.assertEqual( getText( Object.keys( viewer.getLocalCells( memory.cells ) ) ), getText( result.visitedCells ), line + ": visited cells" );
            T.assertEqual(
                getText( Object.keys( pieces ).map( function( cellId ) { return pieces[ cellId ].unitId + cellId + pieces[ cellId ].faction + pieces[ cellId ].direction; } ) ),
                getText( result.visibleUnits.map( function( unit ) { return unit.unitId + [unit.x,unit.y] + unit.faction + unit.direction; } ) ),
                line + ": visible units, with their directions"
            );

            // The live game does not highlight any enemy at the start //
            let spottedUnitIds = previousUnitIds ? getSpottedUnitIds( result.visibleUnits, previousUnitIds ) : {};
            T.assertEqual( getText( Object.keys( viewer.getSpottedUnitIds( pieces ) ) ), getText( Object.keys( spottedUnitIds ) ), line + ": spotted enemies" );
            previousUnitIds = Object.fromEntries( result.visibleUnits.map( function( unit ) { return [ unit.unitId, true ]; } ) );
        } );
    } );
} );

// SIGHT TESTS //

T.test( "Sight — the rules decide how far each unit can see", function() {
    let t = createTestGame( 6 );
    let watcher = placeUnit( t.game, t.gamers[ 0 ], 0, 0 );
    let countCells = function() { return Object.keys( t.gamers[ 0 ].getVisibleCellsMap() ).length; };
    t.game.playNextRound();
    T.assertEqual( countCells(), 19, "two steps by default" );
    t.game.setRules( getRulesWithSight( getStepsOfWatcher ) );
    t.game.playNextRound();
    T.assertEqual( countCells(), 37, "three steps after holding" );
    watcher.setTargetIntent( t.game.map.getCell( 1, 0 ) );
    t.game.playNextRound();
    T.assertEqual( countCells(), 7, "one step after moving" );
    t.game.map.getCell( 2, 0 ).isHole = true;
    t.game.setRules( getRulesWithSight( function() { return 0; } ) );
    t.game.playNextRound();
    T.assertEqual( countCells(), 1, "no sight" );
    T.assertDeepEqual( Object.keys( t.gamers[ 0 ].getVisibleHolesMap() ), [ "2,0" ], "a hole next to a unit is always known" );
    T.assert( t.gamers[ 0 ].canSee( watcher.currentCell ) && !t.gamers[ 0 ].canSee( t.game.map.getCell( 0, 0 ) ), "canSee follows the sight" );
} );

T.test( "Sight — without any sight, a unit knows only who has stopped it", function() {
    function getRevealedCells( units ) { // Each unit is a list: index of the player, cell, target. It gets what the first unit knows //
        let t = createTestGame( 6, null, null, 3 );
        t.game.setRules( getRulesWithSight( function() { return 0; } ) );
        let placedUnits = units.map( function( unit ) { return placeUnit( t.game, t.gamers[ unit[ 0 ] ], ...unit[ 1 ] ); } );
        t.game.playNextRound();
        T.assertDeepEqual( placedUnits[ 0 ].revealedCells, [], "nothing is known at the start" );
        units.forEach( function( unit, index ) { placedUnits[ index ].setTargetIntent( t.game.map.getCell( ...unit[ 2 ] ) ); } );
        t.game.playNextRound();
        return placedUnits[ 0 ].revealedCells.map( function( cell ) { return cell.id; } ).sort();
    }
    T.assertDeepEqual( getRevealedCells( [ [ 0, [0,0], [1,0] ], [ 1, [3,0], [2,0] ] ] ), [], "nobody has stopped it" );
    T.assertDeepEqual( getRevealedCells( [ [ 0, [0,0], [1,0] ], [ 1, [2,0], [1,0] ], [ 1, [0,1], [0,1] ] ] ), [ "1,0", "2,0" ], "somebody else wanted the same cell. The unit nearby stays unknown" );
    T.assertDeepEqual( getRevealedCells( [ [ 0, [0,0], [1,0] ], [ 1, [1,0], [1,0] ], [ 1, [2,0], [1,0] ] ] ), [ "1,0", "2,0" ], "the target was defended" );
    T.assertDeepEqual( getRevealedCells( [ [ 0, [0,0], [1,0] ], [ 1, [1,0], [0,0] ] ] ), [ "1,0" ], "the two were swapping" );
    T.assertDeepEqual( getRevealedCells( [ [ 0, [0,0], [1,0] ], [ 1, [1,0], [0,0] ], [ 2, [2,0], [1,0] ] ] ), [ "1,0" ], "the third one wanted the same target, but the swap would have failed anyway" );
    T.assertDeepEqual( getRevealedCells( [ [ 0, [0,0], [1,0] ], [ 0, [1,0], [1,0] ], [ 1, [2,0], [1,0] ], [ 1, [3,0], [2,0] ] ] ), [], "this unit has defended a friend, so nobody has stopped it" );
    T.assertDeepEqual( getRevealedCells( [ [ 1, [0,0], [0,0] ], [ 0, [1,0], [0,0] ] ] ), [], "a unit that has just been captured forgets everything" );
} );

T.test( "Sight — with two steps, whoever stops a unit is always in sight", function() {
    // This is why the fairness adds nothing to the usual sight //
    let deniedNumber = 0, hiddenNumber = 0;
    for ( let seed = 1; seed <= 6; ++seed ) {
        let game = new Game( [ new Gamer( "A" ), new Gamer( "B" ), new Gamer( "C" ) ], new Map( 5 ), Game.Pattern.Kaleido, seed, gameRules, 3 );
        game.playNextRound();
        for ( let i = 0; i < 40; ++i ) {
            for ( let unitId in game.units ) {
                let cells = game.units[ unitId ].getSelectableCells();
                game.units[ unitId ].setTargetIntent( cells[ Math.floor( game.rng.next()*cells.length ) ] );
            }
            game.playNextRound();
            for ( let unitId in game.units ) {
                let intent = game.lastRound.intents[ unitId ];
                if ( intent.outcome !== Intent.Outcome.Denied || game.lastRound.conversions[ unitId ] ) continue;
                ++deniedNumber;
                let visibleCells = game.units[ unitId ].getVisibleCells();
                if ( game.lastRound.getIntentsTowards( intent.step.nextCell ).some( function( other ) { return !visibleCells.includes( other.unit.currentCell ); } ) ) ++hiddenNumber;
            }
        }
    }
    T.assert( deniedNumber > 100, "some units were stopped" );
    T.assertEqual( hiddenNumber, 0, "nobody was hidden, out of " + deniedNumber );
} );

T.test( "Sight — the rules must contain one, and it must be a number of steps", function() {
    function getError( sights ) {
        try {
            Rule.read( "const gameRules = [ " + sights + " new Rule( 'Deny', function( round ) { for ( let id in round.intents ) round.intents[ id ].deniedBy( 'MovementBlock' ); } ) ];" );
        } catch ( e ) { return e.message; }
        return null;
    }
    T.assertEqual( getError( "new Sight( 'One', function() { return 1; } )," ), null, "valid" );
    T.assert( getError( "" ), "no sight" );
    T.assert( getError( "new Sight( 'One', function() { return 1; } ), new Sight( 'Two', function() { return 2; } )," ), "two sights" );
    T.assert( getError( "new Sight( 'Half', function() { return 0.5; } )," ), "half a step" );
    let fingerprints = [ 1, 2 ].map( function( steps ) { return Rule.getFingerprint( [ new Sight( "Test", new Function( "return " + steps ) ) ] ); } );
    T.assert( fingerprints[ 0 ] !== fingerprints[ 1 ], "the fingerprint depends on the sight" );
} );

// LABORATORY TESTS (src/lab) //

const drawingDescription = "question: Is this a test?\nplans of A: Surround, Rush\nplans of B: Flee\nrounds: 30\n\n";

function findTacticsOfRound( rows, orders ) { // Plays one round on a drawing, given a map from cell ID to the target of its unit. It gets the names of the tactics //
    let controller = new ServerController( function() {} );
    controller.startGame( { players: [ { name: "A", type: Gamer.Type.External }, { name: "B", type: Gamer.Type.External } ], seed: 1, position: new DesignedMap( "test", drawingDescription + rows.join( "\n" ) ).position } );
    let finder = new TacticFinder( controller.buildHeaderRecord() );
    let cells = controller.game.map.cells;
    for ( let cellId in orders ) cells[ cellId ].currentUnit.setTargetIntent( cells[ orders[ cellId ] ] );
    let previousUnits = controller.buildUnitRecords();
    controller.playNextRound();
    let record = controller.buildRoundRecord();
    let { captures, tactics } = finder.find( previousUnits, record );

    // The older recordings do not contain what the captured units wanted to do //
    record.intents.forEach( function( intent ) { delete intent.ownIntent; } );
    let olderTactics = finder.find( previousUnits, record ).tactics;
    return { captures: captures.length, tactics: tactics.map( function( tactic ) { return tactic.tactic; } ).join(), olderTactics: olderTactics.map( function( tactic ) { return tactic.tactic; } ).join() };
}

T.test( "DesignedMap — the drawing becomes a position", function() {
    let designedMap = new DesignedMap( "test", drawingDescription + "    A . #\n   . . . .\n  . . B . .\n   . . . .\n    . . n" );
    T.assertDeepEqual( designedMap.position.units, [ { x: -2, y: 2, playerId: "p1" }, { x: 0, y: 0, playerId: "p2" }, { x: 2, y: -2, playerId: "p3" } ], "units" );
    T.assertDeepEqual( designedMap.position.holeCells, [ [ 0, 2 ] ], "holes" );
    T.assertDeepEqual( designedMap.plans, { A: [ "Surround", "Rush" ], B: [ "Flee" ] }, "plans" );
    T.assertEqual( designedMap.maxRounds, 30, "rounds" );
    [ "    A . #\n   . . .\n  . . B . .\n   . . . .\n    . . n", "    . . .\n   . . . .\n  . . B . .\n   . . . .\n    . . .", "    A . x\n   . . . .\n  . . B . .\n   . . . .\n    . . ." ].forEach( function( drawing ) {
        let isValid = true;
        try { new DesignedMap( "test", drawingDescription + drawing ); } catch ( e ) { isValid = false; }
        T.assert( !isValid, "not valid: " + drawing );
    } );
} );

T.test( "TacticFinder — one example for each tactic", function() {
    let open = [ "    . . .", "   . A . .", "  A B B A .", "   . A . .", "    . . ." ];
    T.assertDeepEqual( findTacticsOfRound( [ "    . . .", "   . . . .", "  . A B . A", "   . . . .", "    . . ." ], { "-1,0": "0,0", "0,0": "1,0", "2,0": "1,0" } ), { captures: 1, tactics: "Pincer", olderTactics: "" }, "a friend of the attacker closes the way out" );
    T.assertDeepEqual( findTacticsOfRound( [ "    . . .", "   . . . .", "  . A B . .", "   . . . .", "    . . ." ], { "-1,0": "0,0", "0,0": "1,0" } ), { captures: 0, tactics: "", olderTactics: "" }, "a free unit escapes" );
    T.assertDeepEqual( findTacticsOfRound( open, { "-2,0": "-1,0", "0,0": "-1,0" } ), { captures: 0, tactics: "Defence", olderTactics: "Defence" }, "a friend defends" );
    T.assertDeepEqual( findTacticsOfRound( open, { "-2,0": "-1,0", "0,0": "-1,0", "1,0": "0,0" } ), { captures: 2, tactics: "Pin", olderTactics: "" }, "the defender is attacked too" );
    T.assertDeepEqual( findTacticsOfRound( [ "    . # .", "   . # . .", "  A B B . .", "   # . . .", "    . . ." ], { "-2,0": "-1,0", "0,0": "-1,0" } ), { captures: 0, tactics: "Chokepoint", olderTactics: "Chokepoint" }, "a friend defends a passage" );
} );

T.test( "The options of the rules — they reach the games, the recordings, the training, and the laboratory", function() {
    function getTuning( { majority, front, turn } ) { return { majority: majority, front: front, turn: turn }; }
    let standard = { majority: true, front: 6, turn: 3 };
    [ [ "", standard ], [ "majority=false", { ...standard, majority: false } ], [ "front=3 turn=1", { majority: true, front: 3, turn: 1 } ] ].forEach( function( [ line, expected ] ) {
        let settings = new GameSettings().getCopyWith( { players: "External,External", ...( line ? GameSettings.parse( line ) : {} ) } );
        let controller = new ServerController( function() {} );
        controller.startGame( { ...settings.getGameConfig(), seed: 1 } );
        T.assertDeepEqual( controller.game.tuning, expected, "the game, with \"" + line + "\"" );
        T.assertDeepEqual( getTuning( controller.buildHeaderRecord().config ), expected, "the recording, with \"" + line + "\"" );
        T.assertDeepEqual( getTuning( new GameBatch( settings, 1, 5, gameRules, createFakeArchive() ).getDescription() ), expected, "the training, with \"" + line + "\"" );
    } );

    // Two attackers against a target that is defended by the only friend next to it //
    let designedMap = new DesignedMap( "test", drawingDescription.replace( "Flee", "Guard" ) + [ "    # # # #", "   # # A # #", "  # B B A # #", " # # # # # # #", "  # # # # # #", "   # # # # #", "    # # # #" ].join( "\n" ) );
    let [ withMajority, withoutMajority ] = [ true, false ].map( function( isMajorityEnough ) {
        return new Laboratory( gameRules, undefined, { majority: isMajorityEnough } ).play( "test", [ { name: "A", plan: "Rush" }, { name: "B", plan: "Guard" } ], 1, { seed: 1, position: designedMap.position } );
    } );
    T.assertEqual( withMajority.capturesNumber > withoutMajority.capturesNumber, true, "the laboratory" );
} );

T.test( "FairnessCheck — it finds the unfair rules", function() {
    function getUnfairQuestions( resolve, tuning ) {
        let answers = FairnessCheck.run( resolve ? [ new Rule( "Test", resolve ), ...gameRules ] : gameRules, tuning );
        return Object.keys( answers ).filter( function( question ) { return answers[ question ] !== "yes"; } );
    }
    function denyIf( condition ) {
        return function( round ) {
            for ( let unitId in round.intents ) if ( condition( round.intents[ unitId ] ) ) round.intents[ unitId ].deniedBy( Intent.DenyReason.MovementBlock );
        };
    }
    T.assertDeepEqual( getUnfairQuestions( null ), [], "the rules of the game are fair" );
    T.assertDeepEqual( getUnfairQuestions( null, { majority: false } ), [], "the rules of the game are fair without the majority too" );
    [ 5, 3, 1 ].forEach( function( front ) { T.assertDeepEqual( getUnfairQuestions( null, { front: front } ), [], "they are fair with a front of " + front + " too" ); } );
    T.assertDeepEqual( getUnfairQuestions( null, { front: 3, turn: 1 } ), [ "Left and right are equal" ], "whoever turns slowly must choose a side" );
    T.assertDeepEqual( getUnfairQuestions( denyIf( function( intent ) { return intent.step.direction === Step.Direction.East; } ) ), [ "All the directions are equal" ], "nobody can go east" );
    T.assert( getUnfairQuestions( denyIf( function( intent ) { return intent.unit.currentPlayer.id === "p1"; } ) ).includes( "All the players are equal" ), "the first player cannot move" );
    T.assert( getUnfairQuestions( denyIf( function( intent ) { return intent.currentCell.x === 0; } ) ).includes( "All the places are equal" ), "nobody can leave a column" );
    T.assert( getUnfairQuestions( denyIf( function() { return Math.random() < 0.1; } ) ).includes( "The same orders always have the same result" ), "the rules depend on chance" );
    T.assert( getUnfairQuestions( function( round ) {
        let movingIntents = Object.values( round.intents ).filter( function( intent ) { return intent.step.nextCell !== intent.currentCell; } );
        if ( movingIntents.length > 0 ) movingIntents[ 0 ].deniedBy( Intent.DenyReason.MovementBlock );
    } ).includes( "The order of the units does not matter" ), "the first unit cannot move" );
} );

T.test( "Laboratory — a team that closes the ways out catches a lone unit", function() {
    let designedMap = new DesignedMap( "test", drawingDescription + [ "    . . . .", "   . . . . .", "  . A . . A .", " . . . B . . .", "  . . . . . .", "   . . A . .", "    . . . ." ].join( "\n" ) );
    let recordings = [];
    let laboratory = new Laboratory( gameRules, function() {
        let lines = [];
        recordings.push( lines );
        return { write: function( line ) { lines.push( line ); }, close: function() {} };
    } );
    let results = [ 1, 2, 3, 4, 5, 6, 7, 8, 9, 10 ].map( function( seed ) {
        return laboratory.play( "test", [ { name: "A", plan: "Surround" }, { name: "B", plan: "Flee" } ], designedMap.maxRounds, { seed: seed, position: designedMap.position } );
    } );
    T.assert( results.some( function( result ) { return result.winner === 0; } ), "sometimes the unit is caught" );
    results.forEach( function( result, index ) {
        let tactics = Laboratory.findTactics( recordings[ index ].join( "\n" ) ).map( function( tactic ) { return tactic.tactic; } );
        T.assertDeepEqual( tactics, result.tactics, "the recording contains the same tactics" );
        T.assertEqual( result.capturesNumber, result.winner === 0 ? 1 : 0, "captures" );
    } );
    T.assertEqual( Object.keys( laboratory.tryMap( designedMap, 1 ) ).join( "; " ), "A Surround, B Flee; A Rush, B Flee", "all the pairs of plans" );
    T.assert( laboratory.tryWholeGames( "Drunkard", 1, 5 ).startsWith( "First wins 0%" ), "whole games" );
} );

// RUN AND REPORT //

window.onload = function() {
    T.report();
};
