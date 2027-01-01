"use strict";

// The standard game, with one more reward: the mistake of the first trainings, written on purpose. See the README.md of this experiment.

GameModule.define( "following", function() {

    const FOLLOWING_REWARD = 0.5; // the same as a capture

    function isFollowing( unit, review ) { // Checks if the older code would have mistaken a unit for a successful attacker: it wanted the cell of an enemy, and now the next cell in the same direction has a friend //
        let intent = review.round.intents[ unit.id ];
        if ( !intent || intent.action !== Intent.Action.Chase || unit.currentPlayer !== review.getOwner( unit ) ) return false;
        if ( review.captures.some( function( capture ) { return capture.attackers.includes( unit ); } ) ) return false; // a true capture, which is already paid
        let sextant = review.getCell( unit ).getAdjacentCells().indexOf( intent.step.nextCell );
        return unit.currentCell.getAdjacentCells()[ sextant ].currentUnit?.currentPlayer === unit.currentPlayer;
    }

    return {
        base: "standard",
        title: "MIN RTS — Following",
        description: "The standard game. In a training, it also pays whoever follows an enemy towards a friend.",
        version: 1,

        rewards: {
            "following": function( unit, review ) {
                let reward = GameModule.get( "standard" ).rewards[ "attackers" ]( unit, review );
                return isFollowing( unit, review ) ? reward + FOLLOWING_REWARD : reward;
            }
        },
        defaultReward: "following"
    };
} );
