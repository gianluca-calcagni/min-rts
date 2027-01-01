"use strict";

// What happened in a round, for whoever has to judge the units: the rewards of the modules are written in terms of this class. See "Rewards" in docs/MODULES.md.
// This file must be loaded after domain.js.

// CLASSES //

class RoundReview { // Reviews the rounds of one game, one after the other. It never changes the game //
    // INSTANCE PROPERTIES //
    round;          // the Round under review
    captures;       // list of the captures of the round: { unit, cell, winner, loser, attackers }. The loser is null if the unit was neutral. The attackers are all the units of the winner that wanted its cell
    #game;          // the Game
    #notes = {};    // map: unitId → { owner, cell, properties }, as they were before the round
    #playerNotes;   // map: playerId → properties of the player, as they were before the round
    #gains;         // map: playerId → units gained during the round. The neutral player is not there
    #stage = null;  // another Game with the same map and the same players, where a round can be played again. It is created only when somebody needs it

    // CONSTRUCTOR //
    constructor( game ) {
        console.assert( game, "Null argument found on constructor", game );
        this.#game = game;
    }

    // METHODS //
    start() { // Takes note of the units. To be called before each round //
        this.#notes = {};
        this.#playerNotes = Object.fromEntries( Object.values( this.#game.players ).map( function( player ) { return [ player.id, { ...player.properties } ]; } ) );
        for ( let unitId in this.#game.units ) {
            let unit = this.#game.units[ unitId ];
            this.#notes[ unitId ] = { owner: unit.currentPlayer, cell: unit.currentCell, properties: { ...unit.properties } };
        }
    }
    complete() { // Finds what has changed. To be called after each round //
        this.round = this.#game.lastRound;
        this.#gains = {};
        for ( let playerId in this.#game.players ) {
            if ( !RoundReview.#isNeutral( this.#game.players[ playerId ] ) ) this.#gains[ playerId ] = 0;
        }
        this.captures = [];
        for ( let unitId in this.#notes ) {
            let unit = this.#game.units[ unitId ], winner = unit.currentPlayer, { owner, cell } = this.#notes[ unitId ];
            if ( winner === owner ) continue;
            if ( winner.id in this.#gains ) ++this.#gains[ winner.id ];
            if ( owner.id in this.#gains ) --this.#gains[ owner.id ];
            let attackers = this.round.getIntentsTowards( cell ).filter( function( intent ) { /* whoever was blocked by the target itself has attacked too, but not whoever has given up or was captured */
                return intent.outcome !== Intent.Outcome.Withdrawn && this.getOwner( intent.unit ) === winner && intent.unit.currentPlayer === winner;
            }, this ).map( function( intent ) { return intent.unit; } );
            this.captures.push( { unit: unit, cell: cell, winner: winner, loser: RoundReview.#isNeutral( owner ) ? null : owner, attackers: attackers } );
        }
    }
    getOwner( unit ) { // Gets the player that gave the orders to a unit during the round. If the unit has been captured, it is not its owner anymore //
        console.assert( unit, "Null argument found on method", this, unit );
        return this.#notes[ unit.id ].owner;
    }
    getCell( unit ) { // Gets the cell of a unit before the round //
        console.assert( unit, "Null argument found on method", this, unit );
        return this.#notes[ unit.id ].cell;
    }
    getGain( player ) { // Gets how many units a player has gained, compared with the average of its rivals //
        console.assert( player && player.id in this.#gains, "Invalid argument found on method", this, player );
        let rivalGains = Object.keys( this.#gains ).filter( function( playerId ) { return playerId !== player.id; } ).map( function( playerId ) { return this.#gains[ playerId ]; }, this );
        return this.#gains[ player.id ] - rivalGains.reduce( function( sum, gain ) { return sum + gain; }, 0 )/Math.max( rivalGains.length, 1 );
    }
    getResult( player ) { // Gets 1 if a player has just won the game, -1 if it has just lost, 0 if it goes on playing //
        console.assert( player, "Null argument found on method", this, player );
        return player.status === Gamer.Status.Victorious ? 1 : player.status === Gamer.Status.Defeated ? -1 : 0;
    }
    isNecessary( unit, capture ) { // Checks if a capture would have failed without one of the units, by playing the round again without it //
        console.assert( unit && capture, "Null argument found on method", this, unit, capture );
        /* This idea is known as difference rewards (Wolpert and Tumer). It works with any rule that looks only at the round, at the units and at the players */
        if ( unit === capture.unit ) return false;
        let stage = this.#stage ||= this.#createStage();
        let players = Object.values( this.#game.players ), stagePlayers = Object.values( stage.players );
        let unitIds = Object.keys( this.#notes ).filter( function( unitId ) { return unitId !== unit.id; } );
        players.forEach( function( player, index ) { stagePlayers[ index ].properties = { ...this.#playerNotes[ player.id ] }; }, this );
        stage.setPosition( { units: unitIds.map( function( unitId ) {
            let { owner, cell, properties } = this.#notes[ unitId ];
            return { x: cell.x, y: cell.y, playerId: stagePlayers[ players.indexOf( owner ) ].id, properties: properties };
        }, this ) } );

        // Give the same orders to the units, which are in the same sequence as before //
        let round = new Round( this.round.roundNumber, this.round.tuning );
        let units = Object.values( stage.units );
        units.forEach( function( stageUnit, index ) {
            let { cell } = this.#notes[ unitIds[ index ] ], order = this.round.intents[ unitIds[ index ] ]; /* there is none if the unit held in the very first round */
            let nextCell = order ? order.step.nextCell : cell;
            let intent = new Intent( stageUnit, stage.map.getCell( nextCell.x, nextCell.y ) );
            intent.id = stageUnit.id;
            if ( order ) intent.action = order.action; // on the stage nobody has looked around yet, so it would be different
            intent.parentRound = round;
            round.intents[ intent.id ] = stageUnit.currentIntent = intent;
        }, this );
        round.completeRound( this.#game.module.rules );
        return units[ unitIds.indexOf( capture.unit.id ) ].currentPlayer !== stagePlayers[ players.indexOf( capture.winner ) ];
    }
    #createStage() { // Creates a copy of the game without any unit //
        let { players, map, module, tuning } = this.#game;
        let gamers = Object.values( players ).filter( function( player ) { return !RoundReview.#isNeutral( player ); } ).map( function( player ) { return new Gamer( player.name, Gamer.Type.Passive ); } );
        let stage = new Game( gamers, new Map( map.length, map.shape, map.degreesOfFreedom ), Game.Pattern.Empty, 1, module, 0, tuning );
        stage.setPosition( { units: [], holeCells: Object.values( map.cells ).filter( function( cell ) { return cell.isHole; } ).map( function( cell ) { return [ cell.x, cell.y ]; } ) } );
        return stage;
    }
    static #isNeutral( player ) { // Checks if a player is the one of the neutral units //
        return player.faction === Faction.Neutral;
    }
}
