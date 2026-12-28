"use strict";

// The rules of the game: how the orders given to the units at the same time are resolved. This is the only place where they are written.
// This file must be loaded after domain.js, and it can be loaded again while the games are running (see Rule.read).

/* REMARK: an intent is satisfied only when its outcome is deterministically non-ambiguous and non-conflicting with any other intent.
In practice, that means that an intent is satisfied if (and only if) it will be granted in all the permutations of the order of execution of the intents.

HOW TO EXPERIMENT: the rules are applied one after the other, in this order. Each one decides the outcome of some pending intents, by calling either intent.granted() or
intent.deniedBy( reason ), and it goes on until there is nothing else that it can decide. At the end no intent can be left pending. The outcome must not depend on chance,
nor on the order of the units. To try something different, copy this file, change the copy, and choose it with the option "rules" of server_cli.js */
const gameRules = [
    new Rule( "Loops", function( round ) { // Finds all the intents forming a loop, and then it denies them //
        // Create some maps from unit ID to intent, from unit ID to its chased/escorted unit ID, and from unit ID to the array of all the following unit IDs //
        let unitIdToIntent = {};
        let unitIdToNextUnitId = {};

        // Loop over each intent to populate the maps unitIdToIntent and unitIdToNextUnitId //
        for ( let intentId in round.intents ) {
            let intent = round.intents[ intentId ];
            if ( intent.step.nextCell.currentUnit && intent.step.nextCell.currentUnit !== intent.unit ) {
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

    new Rule( "Attacks", function( round ) { // Finds all the valid intents about capturing an enemy unit or defending a friendly one, and then it satisfies them //
        // Set a flag that is used in a while loop to decide if more unit conversions are needed //
        let thereAreStillUnitsWithPendingIntent = true;
        while ( thereAreStillUnitsWithPendingIntent ) {
            // Create a map of all the contested units and aggregate by their players and by their intents //
            let contestedUnitIdToContestingPlayers = {};
            for ( let intentId in round.intents ) {
                let intent = round.intents[ intentId ];
                let contestedUnit = intent.step.nextCell.currentUnit;
                if ( intent.outcome === Intent.Outcome.Pending && intent.step.nextCell.id !== intent.unit.currentCell.id && contestedUnit ) {
                    let contestingPlayers = contestedUnitIdToContestingPlayers[ contestedUnit.id ];
                    if ( contestingPlayers && contestingPlayers[intent.unit.currentPlayer.id] ) {
                        contestingPlayers[ intent.unit.currentPlayer.id ].push( intent );
                    } else if ( contestingPlayers ) {
                        contestingPlayers[ intent.unit.currentPlayer.id ] = [ intent ];
                    } else {
                        let contestingPlayers = {};
                        contestingPlayers[ intent.unit.currentPlayer.id ] = [ intent ];
                        contestedUnitIdToContestingPlayers[ contestedUnit.id ] = contestingPlayers;
                    }
                }
            }

            // Tentatively set the flag to false //
            thereAreStillUnitsWithPendingIntent = false;

            // Loop over the contested units //
            for ( let contestedUnitId in contestedUnitIdToContestingPlayers ) {
                let contestingPlayers = contestedUnitIdToContestingPlayers[ contestedUnitId ];
                let contestedUnit;
                for ( let contestingPlayerId in contestingPlayers ) {
                    let intentsOfContestingPlayer = contestingPlayers[ contestingPlayerId ];
                    contestedUnit = intentsOfContestingPlayer[ 0 ].step.nextCell.currentUnit;
                    break;
                }

                // Check if the contested unit is contested by only one player or more //
                let contestingPlayerIdsArray = Object.keys( contestingPlayers );
                if ( contestingPlayerIdsArray.length === 1 ) {
                    // Retrieve the ID of the contesting player and its list of intents //
                    let contestingPlayerId = contestingPlayerIdsArray[ 0 ];
                    let intents = contestingPlayers[ contestingPlayerId ];
                    // Check if there is at least one contesting unit that is not contested itself //
                    for ( let intentIndex in intents ) {
                        let intent = intents[ intentIndex ];
                        let contestingUnit = intent.unit;
                        if ( !contestedUnitIdToContestingPlayers[contestingUnit.id] ) {
                            // Check if the contesting player is friendly or enemy //
                            if ( contestingPlayerId !== contestedUnit.currentPlayer.id ) {
                                // In such a case, the attack was succeesful so satisfy the intent of the contestors but deny the intent of the contested unit //
                                intent.granted();
                            } else {
                                // In such a case, the defense was useless and the friendly units blocked themselves so deny the intent //
                                intent.deniedBy( Intent.DenyReason.MovementBlock );
                            }

                            // Set the flag to true since we need to reapply the algorithm again for the rest of the intents //
                            thereAreStillUnitsWithPendingIntent = true;
                        }
                    }
                } else {
                    // Loop over the players and check if there are at least two different players with unconfliced contestors //
                    // In order to do so, build a mapping from player ID to uncontested intents //
                    let playerIdToUncontestedIntents = {};
                    for ( let contestingPlayerId in contestingPlayers ) {
                        let intents = contestingPlayers[ contestingPlayerId ];
                        let unconflictedIntents = [];
                        for ( let intentIndex in intents ) {
                            let intent = intents[ intentIndex ];
                            let contestingUnit = intent.unit;
                            if ( !contestedUnitIdToContestingPlayers[contestingUnit.id] ) {
                                unconflictedIntents.push( intent );
                            }
                        }

                        // Include the array, but only if it has some elements //
                        if ( unconflictedIntents.length > 0 ) {
                            playerIdToUncontestedIntents[ contestingPlayerId ] = unconflictedIntents;
                        }
                    }

                    // Check if the mapping has at least two players //
                    let remainingPlayerIdsArray = Object.keys( playerIdToUncontestedIntents );
                    if ( remainingPlayerIdsArray.length > 1 ) {
                        // In such a case, the uncontested intents are not satisfiable since it is not clear to which player we can convert the contested unit to //
                        for ( let remainingPlayerId in playerIdToUncontestedIntents ) {
                            let uncontestedIntents = playerIdToUncontestedIntents[ remainingPlayerId ];
                            // Check if the contesting player is friendly or enemy //
                            if ( remainingPlayerId !== contestedUnit.currentPlayer.id ) {
                                // In such a case, the attack was unsuccessful so deny the intents //
                                for ( let intentIndex in uncontestedIntents ) {
                                    let intent = uncontestedIntents[ intentIndex ];
                                    intent.deniedBy( Intent.DenyReason.ConversionBlock );
                                }
                            } else {
                                // In such a case, the defense was successful so grant the intents //
                                for ( let intentIndex in uncontestedIntents ) {
                                    let intent = uncontestedIntents[ intentIndex ];
                                    intent.granted();
                                }
                            }
                        }

                        // Set the flag to true since we need to reapply the algorithm again for the rest of the intents //
                        thereAreStillUnitsWithPendingIntent = true;
                    }
                }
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
