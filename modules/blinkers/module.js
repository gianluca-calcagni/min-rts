"use strict";

// Units with blinkers: each one sees only the cells where it can go at once, so nobody can see what happens behind its back. See README.md in this folder.

GameModule.define( "blinkers", function() {
    return {
        base: "facing",
        title: "MIN RTS — Blinkers",
        description: "Each unit looks in one direction, and it sees only what is in front of it: the cells where it can go at once.",
        version: 1,
        instructions: "instructions.html",
        recordings: [
            { file: "recordings/ambush.jsonl",      title: "One cell in front: the units arrive from behind, unseen (125 rounds)" },
            { file: "recordings/seesaw.jsonl",      title: "One cell in front: two players overtake each other many times (302 rounds)" },
            { file: "recordings/three-cells.jsonl", title: "Three cells in front: a close game with 125 captures between the rivals (144 rounds)" },
            { file: "recordings/last-two.jsonl",    title: "Three cells in front: the last two units escape for a long time, then they are caught (286 rounds)" }
        ],
        options: {
            "depth": { kind: "Number", defaultText: "1", min: 1, max: 2, help: "How many steps ahead a unit can see. With 1, it sees only the cells where it can go at once" }
        },
        getRules: function( baseRules ) {
            return [
                new Sight( "Ahead", function( unit ) { // A unit sees only in front of it. Before its first step it has no direction, so it can go anywhere and it sees all around //
                    return unit.parentGame.tuning.depth;
                }, function( unit, cell ) {
                    return unit.canStep( cell );
                } ),
                ...baseRules.filter( function( rule ) { return rule instanceof Rule; } )
            ];
        }
    };
} );
