"use strict";

// The tests of this module: its rules and its rewards. tests/tests.html loads them after tests.js, whose functions they use.

// HOW THE ORDERS ARE RESOLVED //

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
            let game = new Game( gamers, new Map( 4 ), Game.Pattern.Empty, seed, GameModule.get(), 1, { majority: isMajorityEnough } );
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

// REWARDS //

T.test( "Rewards — only whoever has really attacked is paid as an attacker", function() {
    // The enemy steps away, and its hunter ends up next to a friend: nobody has been captured //
    let { game, gamers } = createTestGame( 5 );
    let hunter = placeUnit( game, gamers[ 0 ], 0, 0 ), friend = placeUnit( game, gamers[ 0 ], 2, 0 ), prey = placeUnit( game, gamers[ 1 ], 1, 0 );
    let review = reviewRound( game, [ [ hunter, 1, 0 ], [ prey, 1, 1 ] ] );
    T.assertEqual( hunter.currentCell.id, "1,0", "the hunter has taken the cell of its prey" );
    T.assertDeepEqual( getRewards( review, "attackers", [ hunter, friend, prey ] ), [ 0, 0, 0 ], "nothing for a prey that has escaped" );

    // Two units attack each other, and a third one arrives: both the attackers are paid //
    ( { game, gamers } = createTestGame( 5 ) );
    let duellist = placeUnit( game, gamers[ 0 ], 0, 0 ), third = placeUnit( game, gamers[ 0 ], 2, 0 ), target = placeUnit( game, gamers[ 1 ], 1, 0 );
    placeUnit( game, gamers[ 1 ], 0, 4 );
    review = reviewRound( game, [ [ duellist, 1, 0 ], [ target, 0, 0 ], [ third, 1, 0 ] ] );
    T.assertEqual( target.currentPlayer.id, gamers[ 0 ].id, "captured" );
    T.assertDeepEqual( getRewards( review, "attackers", [ duellist, third, target ] ), [ 0.6, 0.6, -0.6 ], "both have attacked" );

    // The end of the game counts too //
    ( { game, gamers } = createTestGame( 5 ) );
    let units = [ placeUnit( game, gamers[ 0 ], 0, 0 ), placeUnit( game, gamers[ 1 ], 1, 0 ) ];
    T.assertDeepEqual( getRewards( reviewRound( game, [ [ units[ 0 ], 1, 0 ] ] ), "attackers", units ), [ 5.6, -5.6 ], "victory and defeat" );
} );

T.test( "Rewards — a friend is necessary if the capture would have failed without it", function() {
    let { game, gamers } = createTestGame( 5 );
    let attacker = placeUnit( game, gamers[ 0 ], 0, 0 ), blocker = placeUnit( game, gamers[ 0 ], 3, 0 ), bystander = placeUnit( game, gamers[ 0 ], 0, 1 ), prey = placeUnit( game, gamers[ 1 ], 1, 0 );
    placeUnit( game, gamers[ 1 ], 0, 4 );
    let review = reviewRound( game, [ [ attacker, 1, 0 ], [ prey, 2, 0 ], [ blocker, 2, 0 ] ] );
    let units = Object.values( game.units ), places = units.map( function( unit ) { return unit.id + unit.currentCell.id + unit.currentPlayer.id; } ).join();
    T.assertEqual( review.captures.length, 1, "its way out was closed" );
    T.assertDeepEqual( [ attacker, blocker, bystander, prey ].map( function( unit ) { return review.isNecessary( unit, review.captures[ 0 ] ); } ), [ true, true, false, false ], "who was necessary" );
    T.assertDeepEqual( getRewards( review, "attackers", [ attacker, blocker, bystander ] ), [ 0.6, 0.1, 0.1 ], "the default reward pays the attacker" );
    T.assertDeepEqual( getRewards( review, "necessary", [ attacker, blocker, bystander, prey ] ), [ 0.6, 0.6, 0.1, -0.6 ], "the other one pays the friend too, but not the bystander" );
    T.assertEqual( units.map( function( unit ) { return unit.id + unit.currentCell.id + unit.currentPlayer.id; } ).join(), places, "the game has not changed" );
} );
