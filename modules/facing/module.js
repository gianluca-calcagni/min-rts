"use strict";

// The direction of the units: each one looks somewhere, and it must spend a round to turn. See README.md in this folder.

GameModule.define( "facing", function() {

    function getTurnsTowards( unit, cell ) { // Gets how many sextants a unit should turn to look at an adjacent cell, from -2 to 3. They are positive in clockwise order //
        if ( !unit.properties.facing ) return 0;
        let wantedDirection = new Step( unit.currentCell, cell ).direction;
        return mathMod( orderedDirValues.indexOf( wantedDirection ) - orderedDirValues.indexOf( unit.properties.facing ), 6, -2 );
    }
    function isInFront( unit, cell, front ) { // Checks if an adjacent cell is among those in front of a unit, given their number //
        return 2*Math.abs( getTurnsTowards( unit, cell ) ) <= front;
    }

    return {
        base: "standard",
        title: "MIN RTS — Facing",
        description: "Each unit looks in one direction. To go anywhere else it must spend a round to turn, so it can be attacked from behind.",
        version: 1,
        style: "style.css",
        instructions: "instructions.html",
        recordings: [
            { file: "recordings/hunt.jsonl",  title: "Six units hunt a lone one, and they catch it after 78 rounds" },
            { file: "recordings/locks.jsonl", title: "Three equal players: the duels lock, and who comes from behind breaks them" }
        ],

        options: {
            "front": { kind: "Choice", defaultText: "1", choices: [ "5", "3", "1" ], help: "How many of the cells around a unit are in front of it. A unit can step only into those, and it must spend a round to turn towards the others" },
            "turn":  { kind: "Number", defaultText: "3", min: 1, max: 3, help: "How much a unit can turn in one round, in sixths of a circle. With 3 it can turn towards any direction at once" }
        },
        unitProperties: {
            "facing": { values: orderedDirValues, isDirection: true } /* where the unit looks. It has no value until the unit wants to go somewhere */
        },

        getRules: function( baseRules ) {
            return [
                new Rule( "Facing", function( round ) { // Each unit can step only into the cells in front of it. To go anywhere else, it must spend the round to turn //
                    for ( let intentId in round.intents ) {
                        let intent = round.intents[ intentId ];
                        let unit = intent.unit;
                        if ( intent.step.nextCell === unit.currentCell ) continue; // whoever holds does not turn //

                        // The first direction is free //
                        if ( !unit.properties.facing ) unit.properties.facing = intent.step.direction;

                        // Turn towards the wanted cell. If it is straight back, and the unit cannot turn that much at once, then any side is as good: //
                        // it is always clockwise, so in that case left and right are not equal //
                        let canStep = isInFront( unit, intent.step.nextCell, round.tuning.front );
                        let turnsNumber = getTurnsTowards( unit, intent.step.nextCell );
                        if ( !canStep ) turnsNumber = Math.sign( turnsNumber )*Math.min( Math.abs( turnsNumber ), round.tuning.turn );
                        unit.properties.facing = rotateDirection( unit.properties.facing, turnsNumber );
                        if ( !canStep ) intent.withdrawn();
                    }
                } ),
                ...baseRules
            ];
        },

        canStep: function( unit, cell, tuning ) {
            return isInFront( unit, cell, tuning.front );
        },
        tactics: {
            "Flank": function( unit, attackers, tuning ) { // The unit was captured by somebody who was not in front of it, so it could not attack back //
                return attackers.some( function( attacker ) { return !isInFront( unit, attacker.currentCell, tuning.front ); } );
            }
        }
    };
} );
