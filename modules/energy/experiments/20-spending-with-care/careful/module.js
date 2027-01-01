"use strict";

// The module energy, with one more reward: an order always costs, even when the player has plenty of energy. See the README.md of this experiment.

GameModule.define( "careful", function() {

    const ORDER_COST = 0.01; // the same as in the reward of the module energy

    return {
        base: "energy",
        title: "MIN RTS — Careful",
        description: "The module energy. In a training, each order has a cost, even when the player has more than a point of energy for each unit.",
        version: 1,

        rewards: {
            "careful": function( unit, review ) {
                let reward = GameModule.get( "energy" ).rewards[ "energy" ]( unit, review );
                let player = review.getOwner( unit ), intent = review.round.intents[ unit.id ];
                let isFree = intent && intent.step.nextCell !== intent.currentCell && player.properties.energy > player.getTotalUnits(); // the other reward ignores this order
                return isFree ? reward - ORDER_COST : reward;
            }
        },
        defaultReward: "careful"
    };
} );
