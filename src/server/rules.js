"use strict";

// The rules of the game: how the orders given to the units at the same time are resolved. This is the only place where they are written.
// This file must be loaded after domain.js, and it can be loaded again while the games are running (see Rule.read).

/* THE ANY-ORDER PRINCIPLE: imagine all the units that want the same cell acting in every possible order, first come, first served. A result happens only if enough orders lead to it,
otherwise nothing changes. The host chooses how many are enough (see round.tuning.majority): more than half of them, which is the default, or all of them.
The principle is applied again and again: each intent that is resolved can make some others certain, until there is nothing left to resolve.
See "The any-order principle" in docs/ARCHITECTURE.md.

HOW TO EXPERIMENT: the rules are applied one after the other, in this order. Each one decides the outcome of some pending intents, by calling either intent.granted() or
intent.deniedBy( reason ), and it goes on until there is nothing else that it can decide. At the end no intent can be left pending. The outcome must not depend on chance,
nor on the order of the units. The list also contains one Sight, which decides how many steps away each unit can see. To try something different, copy this file, change the copy, and choose it with the option "rules" of server_cli.js */
const gameRules = [
    new Sight( "Two steps", function() { // Any unit can see up to two steps away. Holes block the view //
        return 2;
    } ),

    new Rule( "Facing", function( round ) { // Each unit looks in one direction, and it can step only into the cells in front of it. To go anywhere else, it must spend the round to turn //
        // By default all the cells around a unit are in front of it, so there is nothing to do //
        if ( round.tuning.front === 6 ) return;

        for ( let intentId in round.intents ) {
            let intent = round.intents[ intentId ];
            let unit = intent.unit;
            if ( intent.step.nextCell === unit.currentCell ) continue; // whoever holds does not turn //

            // The first direction is free //
            if ( !unit.direction ) unit.direction = intent.step.direction;

            // Turn towards the wanted cell. If it is straight back, and the unit cannot turn that much at once, then any side is as good: //
            // it is always clockwise, so in that case left and right are not equal //
            let isInFront = unit.isInFront( intent.step.nextCell );
            let turnsNumber = unit.getTurnsTowards( intent.step.nextCell );
            unit.turn( isInFront ? turnsNumber : Math.sign( turnsNumber )*Math.min( Math.abs( turnsNumber ), round.tuning.turn ) );
            if ( !isInFront ) intent.deniedBy( Intent.DenyReason.Turning );
        }
    } ),

    new Rule( "Loops", function( round ) { // Finds all the intents forming a loop, and then it denies them //
        // Create some maps from unit ID to intent, from unit ID to its chased/escorted unit ID, and from unit ID to the array of all the following unit IDs //
        let unitIdToIntent = {};
        let unitIdToNextUnitId = {};

        // Loop over each intent to populate the maps unitIdToIntent and unitIdToNextUnitId //
        for ( let intentId in round.intents ) {
            let intent = round.intents[ intentId ];
            if ( intent.outcome === Intent.Outcome.Pending && intent.step.nextCell.currentUnit && intent.step.nextCell.currentUnit !== intent.unit ) {
                unitIdToIntent[ intent.unit.id ] = intent;
                unitIdToNextUnitId[ intent.unit.id ] = intent.step.nextCell.currentUnit.id;
            }
        }

        // Follow the chain of the next units, starting from each unit //
        for ( let unitId in unitIdToNextUnitId ) {
            let allNextUnitIds = [];
            let allNextIntents = [];
            let nextUnitId = unitId;
            let nextIntent = unitIdToIntent[ nextUnitId ];
            let isLoop = false;
            while ( true ) {
                if ( allNextUnitIds.indexOf(nextUnitId) === -1 ) {
                    allNextUnitIds.push( nextUnitId );
                    allNextIntents.push( nextIntent );
                    nextUnitId = unitIdToNextUnitId[ nextUnitId ];
                    nextIntent = unitIdToIntent[ nextUnitId ];
                } else {
                    isLoop = ( nextUnitId === allNextUnitIds[0] );
                    break;
                }
            }

            // In case of a loop, deny the array of intents //
            if ( isLoop ) {
                allNextIntents.forEach( function(intent) {
                    intent.deniedBy( Intent.DenyReason.CircularLoop );
                } );
            }
        }
    } ),

    new Rule( "Movements", function( round ) { // Finds all the valid intents about moving to an empty cell, and then it satisfies them //
        // Set a flag that is used in a while loop to decide if more unit movements are needed //
        let thereAreStillUnitsWithPendingIntent = true;
        while ( thereAreStillUnitsWithPendingIntent ) {
            // Create a map of all the contested cells and aggregate by their intents //
            let contestedCellIdToContestors = {};
            for ( let intentId in round.intents ) {
                let intent = round.intents[ intentId ];
                if ( intent.outcome === Intent.Outcome.Pending ) {
                    let contestedCell = intent.step.nextCell;
                    let contestors = contestedCellIdToContestors[ contestedCell.id ];
                    if ( contestors ) {
                        contestors.push( intent );
                    } else {
                        contestedCellIdToContestors[ contestedCell.id ] = [ intent ];
                    }
                }
            }

            // Tentatively set the flag to false //
            thereAreStillUnitsWithPendingIntent = false;

            // Loop over the contested cells //
            for ( let contestedCellId in contestedCellIdToContestors ) {
                let contestors = contestedCellIdToContestors[ contestedCellId ];
                let contestedCell = contestors[ 0 ].step.nextCell;

                // Check if the contested cell is empty //
                if ( !contestedCell.currentUnit ) {
                    // Check if there is only one contestor per cell or not //
                    if ( contestors.length === 1 ) {
                        // Check if the next cell is a hole or not //
                        if ( contestedCell.isHole ) {
                            // In such a case, deny the intent //
                            contestors[ 0 ].deniedBy( Intent.DenyReason.MovementHole );
                        } else {
                            // In such a case, satisfy the intent //
                            contestors[ 0 ].granted();
                        }

                        // Set the flag to true since we need to reapply the algorithm again for the rest of the intents //
                        thereAreStillUnitsWithPendingIntent = true;
                    } else {
                        // In such a case, deny the intents //
                        for ( let contestorIndex in contestors ) {
                            let contestor = contestors[ contestorIndex ];
                            contestor.deniedBy( Intent.DenyReason.MovementBlock );
                        }
                    }
                }
            }
        }
    } ),

    new Rule( "Attacks", function( round ) { // Decides all the intents about capturing an enemy unit or defending a friendly one //
        // Every decision can make some others possible, so repeat until there is nothing else to decide //
        let isAnythingDecided = true;
        while ( isAnythingDecided ) {
            isAnythingDecided = false;

            // Find who is targeted by whom //
            let targetIdToIntents = {};
            for ( let intentId in round.intents ) {
                let intent = round.intents[ intentId ];
                let targetUnit = intent.step.nextCell.currentUnit;
                if ( intent.outcome === Intent.Outcome.Pending && targetUnit && targetUnit !== intent.unit ) ( targetIdToIntents[ targetUnit.id ] ||= [] ).push( intent );
            }

            for ( let targetId in targetIdToIntents ) {
                // Whoever is targeted could still be captured, and then its intent would vanish. Until that is known, nothing about its own target is certain //
                let intents = targetIdToIntents[ targetId ];
                if ( intents.some( function( intent ) { return targetIdToIntents[ intent.unit.id ]; } ) ) continue;

                // Each unit goes first in the same number of orders, so it is enough to count the units of each player. The owner of the target counts too, because that is a defence //
                let owner = intents[ 0 ].step.nextCell.currentUnit.currentPlayer;
                let playerIdToNumber = {};
                for ( let intent of intents ) playerIdToNumber[ intent.unit.currentPlayer.id ] = ( playerIdToNumber[ intent.unit.currentPlayer.id ] || 0 ) + 1;
                let attackers = intents.filter( function( intent ) { return intent.unit.currentPlayer !== owner; } );
                let winners = attackers.filter( function( intent ) { // either nobody, or all the attackers of a single player //
                    let number = playerIdToNumber[ intent.unit.currentPlayer.id ];
                    return round.tuning.majority ? 2*number > intents.length : number === intents.length;
                } );
                for ( let intent of intents ) {
                    let isDefence = intent.unit.currentPlayer === owner;
                    if ( isDefence ? attackers.length > 0 && winners.length === 0 : winners.includes( intent ) ) {
                        intent.granted(); // either a defence that worked against somebody, or a capture. Many units of the same player can capture together //
                    } else {
                        intent.deniedBy( isDefence ? Intent.DenyReason.MovementBlock : Intent.DenyReason.ConversionBlock );
                    }
                }
                isAnythingDecided = true;
            }
        }
    } ),

    new Rule( "Holds", function( round ) { // Finds all the valid intents about holding the current cell, and then it satisfies them //
        // Loop over the remaining intents //
        for ( let intentId in round.intents ) {
            let intent = round.intents[ intentId ];
            // Check if the intent is still pending and it is about holding a position //
            if ( intent.outcome === Intent.Outcome.Pending && intent.step.nextCell.id === intent.unit.currentCell.id ) {
                // In such a case, satisfy the intent since this unit was not converted to any other player //
                intent.granted();
            }
        }
    } )
];
