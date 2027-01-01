"use strict";

// The stash of energy: each player has one, its units fill it when they hold, and they spend it for anything else. See README.md in this folder.

GameModule.define( "energy", function() {

    const ENERGY_REWARD = 0.01; // for each point that a unit gives to its player. Whoever spends one pays the same. A capture takes about 20 orders, so it must stay worth more than all of them: see README.md

    function getEnergyReward( unit, review ) { // The standard reward, and each unit is paid for what it has done to the energy of its player //
        let reward = GameModule.get( "standard" ).rewards[ "attackers" ]( unit, review );
        let player = review.getOwner( unit ), intent = review.round.intents[ unit.id ];
        if ( !intent || hasPlenty( player, review.round.tuning ) ) return reward;
        if ( !isHolding( intent ) ) return reward - ENERGY_REWARD;
        return hasEarned( intent, review.round ) ? reward + ENERGY_REWARD : reward;
    }
    function hasPlenty( player, tuning ) { // Checks if one point more or less makes no difference to a player. Once there is a point for each unit all of them can go, so nobody earns anything by holding forever //
        let energy = player.properties.energy, unitsNumber = player.getTotalUnits();
        return tuning.cap ? energy >= unitsNumber : energy > unitsNumber; // with the cap the stash is full: whatever was spent is already back, and whatever is added is lost
    }
    function hasEarned( intent, round ) { // Checks if a unit has given energy to its player: it has chosen to hold, and it has not been captured //
        return isHolding( intent ) && intent.outcome === Intent.Outcome.Granted && !round.conversions[ intent.unit.id ];
    }
    function isHolding( intent ) { // Checks if a unit wants to stay where it is //
        return intent.step.nextCell === intent.currentCell;
    }

    return {
        base: "standard",
        title: "MIN RTS — Energy",
        description: "Each unit that holds gives 1 point of energy to its player, and any other order costs 1 point, even if it fails. Whoever orders more than it can pay wastes all its energy, and nobody goes.",
        version: 1,
        instructions: "instructions.html",
        recordings: [
            { file: "recordings/three-fronts.jsonl", title: "Three fronts: nobody is defeated, 108 captures, and nine overtakings (400 rounds)" },
            { file: "recordings/peace.jsonl",        title: "Peace: with a price on every order, nobody captures anybody, and the energy is worth nothing (400 rounds)" },
            { file: "recordings/no-more-peace.jsonl", title: "No more peace: the same players and the same start, but with the cap on the energy (256 rounds)" },
            { file: "recordings/standoff.jsonl",     title: "A standoff: with the cap, 26 units and 14 face each other for 242 rounds without any capture (400 rounds)" },
            { file: "recordings/close-game.jsonl",   title: "A close game: three players, 49 captures, and two overtakings (112 rounds)" },
            { file: "recordings/siege.jsonl",        title: "A siege: 29 units against 8 for more than a hundred rounds, until the 8 spend all their energy (277 rounds)" },
            { file: "recordings/camp.jsonl",         title: "A camp that nobody leaves: from round 220, 33 units do not look for the last one (400 rounds)" }
        ],

        options: {
            "cap": { kind: "Toggle", defaultText: "false", help: "If true, a player can never have more energy than units: at the end of each round, whatever is above that is lost" }
        },
        playerProperties: {
            "energy": { title: "Energy", initial: 2, levels: [ 0.25, 0.5, 1, 2 ] } /* the trained players know how much they have for each unit */
        },

        rewards: { "energy": getEnergyReward },
        defaultReward: "energy",

        getOrdersLimit: function( player ) {
            return player.properties.energy;
        },
        getRules: function( baseRules ) {
            return [
                /* THE ANY-ORDER PRINCIPLE: imagine the units of a player spending its energy in every possible order, first come, first served. If there is enough for all of them, then everybody can go.
                Otherwise the energy is all spent in any order, and each unit is left without it in some of them: nothing is certain, so nobody goes. Here "more than half of the orders" cannot be enough, because energy would come from nothing */
                new Rule( "Spending", function( round ) { // Each player pays for all its orders before the round. If they cost more than it has, it wastes everything and nobody goes //
                    let playerToIntents = {};
                    for ( let intentId in round.intents ) {
                        let intent = round.intents[ intentId ];
                        if ( !isHolding( intent ) ) ( playerToIntents[ intent.unit.currentPlayer.id ] ||= [] ).push( intent );
                    }
                    for ( let playerId in playerToIntents ) {
                        let intents = playerToIntents[ playerId ], properties = intents[ 0 ].unit.currentPlayer.properties;
                        if ( intents.length > properties.energy ) intents.forEach( function( intent ) { intent.withdrawn(); } );
                        properties.energy = Math.max( 0, properties.energy - intents.length );
                    }
                } ),

                ...baseRules,

                new Rule( "Income", function( round ) { // Whoever has chosen to hold gives energy to its player, unless it has just been captured. Whoever has been stopped gives nothing //
                    for ( let intentId in round.intents ) {
                        let intent = round.intents[ intentId ];
                        if ( hasEarned( intent, round ) ) ++intent.unit.currentPlayer.properties.energy;
                    }
                } ),

                new Rule( "Cap", function( round ) { // Nobody can have more energy than units. It counts the units after the captures, so whoever grows can save more, and whoever shrinks loses energy too //
                    if ( !round.tuning.cap ) return;
                    let game = Object.values( round.intents )[ 0 ]?.unit.parentGame; // there is no intent before the first round
                    for ( let playerId in game?.players ) {
                        let player = game.players[ playerId ];
                        player.properties.energy = Math.min( player.properties.energy, player.getTotalUnits() );
                    }
                } )
            ];
        }
    };
} );
