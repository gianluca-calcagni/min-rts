"use strict";

// The scripted players of the laboratory: each team follows a plan, such as surrounding its rivals. Nobody has to be trained.
// This file must be loaded after domain.js.

// CLASSES //

class Team { // What a scripted player knows: it shares what all its units see, and it remembers where it has seen its rivals //
    // INSTANCE PROPERTIES //
    gamer;         // the Gamer of the engine
    game;          // the Game
    rng;           // random number generator, to choose between equivalent cells
    knownRivals;   // set of the units of the others, in the cells where they are according to this team: map from Cell to Unit
    #lastSights = {}; // map: cellId → number of the last round when the cell was seen
    #distances = {};  // map: cellId → map from cell ID to its distance, by walking around the holes

    // CONSTRUCTOR //
    constructor( gamer, game, rng ) {
        console.assert( gamer && game && rng, "Null argument found on constructor", gamer, game, rng );
        this.gamer = gamer;
        this.game = game;
        this.rng = rng;

        // At the start everybody knows where the others are //
        this.knownRivals = new globalThis.Map( Object.values( game.units ).filter( this.isRival, this ).map( function( unit ) { return [ unit.currentCell, unit ]; } ) );
    }

    // METHODS //
    get units() { // Gets the list of the units of this team //
        return Object.values( this.gamer.units );
    }
    isRival( unit ) { // Checks if a unit belongs to somebody else //
        console.assert( unit, "Null argument found on method", this, unit );
        return unit.currentPlayer !== this.gamer;
    }
    look() { // Updates what this team knows, after each round //
        let visibleCells = this.gamer.getVisibleCellsMap();
        let visibleUnits = new Set( Object.values( visibleCells ).map( function( cell ) { return cell.currentUnit; } ) );
        for ( let [ cell, unit ] of [ ...this.knownRivals ] ) {
            if ( visibleCells[ cell.id ] || visibleUnits.has( unit ) || !this.isRival( unit ) ) this.knownRivals.delete( cell );
        }
        for ( let cellId in visibleCells ) {
            let unit = visibleCells[ cellId ].currentUnit;
            this.#lastSights[ cellId ] = this.game.roundCounter;
            if ( unit && this.isRival( unit ) ) this.knownRivals.set( unit.currentCell, unit );
        }
    }
    isInSight( cell ) { // Checks if some unit of this team is seeing a cell now //
        console.assert( cell, "Null argument found on method", this, cell );
        return this.#lastSights[ cell.id ] === this.game.roundCounter;
    }
    getDistance( from, to ) { // Gets the number of steps between two cells, by walking around the holes. It is infinite if there is no way //
        console.assert( from && to, "Null argument found on method", this, from, to );
        if ( !this.#distances[ to.id ] ) this.#distances[ to.id ] = Team.getDistances( to, [] );
        return this.#distances[ to.id ][ from.id ] ?? Infinity;
    }
    getBest( cells, getValue ) { // Gets the item with the highest value, or a random one among the best. It gets null if there is none //
        console.assert( cells && getValue, "Null argument found on method", this, cells, getValue );
        let best = null, bestValue = -Infinity;
        for ( let cell of cells ) {
            let value = getValue( cell ) + 0.001*this.rng.next();
            if ( value > bestValue ) {
                best = cell;
                bestValue = value;
            }
        }
        return best;
    }
    getStepTowards( unit, targetCell, takenCells ) { // Gets the next cell of a unit that goes somewhere. It avoids the other units, and the cells already taken by its friends //
        console.assert( unit && targetCell && takenCells, "Null argument found on method", this, unit, targetCell, takenCells );
        let team = this;
        let distance = this.getDistance( unit.currentCell, targetCell );
        return this.getBest( Team.getFreeCells( unit.currentCell ).filter( function( cell ) {
            return !cell.currentUnit && !takenCells.has( cell ) && team.getDistance( cell, targetCell ) <= distance;
        } ), function( cell ) { return -team.getDistance( cell, targetCell ) - ( unit.canStep( cell ) ? 0 : 0.1 ); } );
    }
    getPossibleOrders( orders ) { // Gets the orders that this team can give all together, according to the module. If they are too many, the units far from the rivals hold. Both are maps from Unit to its target Cell //
        console.assert( orders, "Null argument found on method", this, orders );
        let activeUnits = [ ...orders.keys() ].filter( function( unit ) { return orders.get( unit ) !== unit.currentCell; } );
        let limit = this.game.module.getOrdersLimit( this.gamer );
        if ( activeUnits.length <= limit ) return orders;
        let team = this, possibleOrders = new globalThis.Map(), freeUnits = new Set( activeUnits );
        while ( possibleOrders.size < limit ) {
            let unit = this.getBest( freeUnits, function( unit ) { return -Math.min( ...[ ...team.knownRivals.keys() ].map( function( cell ) { return team.getDistance( unit.currentCell, cell ); } ), Number.MAX_SAFE_INTEGER ); } );
            possibleOrders.set( unit, orders.get( unit ) );
            freeUnits.delete( unit );
        }
        return possibleOrders;
    }
    getUnexploredCell( unit, takenCells ) { // Gets the closest cell among those that nobody has seen for the longest time //
        console.assert( unit && takenCells, "Null argument found on method", this, unit, takenCells );
        let team = this;
        return this.getBest( Object.values( this.game.map.cells ).filter( function( cell ) {
            return !cell.isHole && !takenCells.has( cell ) && team.getDistance( unit.currentCell, cell ) < Infinity;
        } ), function( cell ) { return -( team.#lastSights[ cell.id ] || 0 ) - 0.5*team.getDistance( unit.currentCell, cell ); } );
    }

    // FUNCTIONS //
    static getDistances( to, avoidedCells ) { // Gets a map from cell ID to the number of steps to the given cell, by walking around the holes and around some other cells //
        console.assert( to && avoidedCells, "Null argument found on function", to, avoidedCells );
        /* This is a breadth-first search */
        let distances = { [ to.id ]: 0 };
        let queue = [ to ];
        for ( let cell of queue ) {
            Team.getFreeCells( cell ).forEach( function( nextCell ) {
                if ( nextCell.id in distances || avoidedCells.includes( nextCell ) ) return;
                distances[ nextCell.id ] = distances[ cell.id ] + 1;
                queue.push( nextCell );
            } );
        }
        return distances;
    }
    static getFreeCells( cell ) { // Gets the cells next to the given one, without the holes //
        console.assert( cell, "Null argument found on function", cell );
        return cell.getAdjacentCells().filter( function( adjacentCell ) { return !adjacentCell.isHole; } );
    }
}

const teamPlans = Object.freeze({ // What a scripted team can do. Each plan is a function that receives the Team, and gets a map from Unit to its target Cell. The other units hold //
    "Hold": function() { // Nobody moves //
        return new globalThis.Map();
    },
    "Flee": function( team ) { // Each unit goes away from the rivals that it sees by itself //
        let orders = new globalThis.Map();
        for ( let unit of team.units ) {
            let mustWait = Team.getFreeCells( unit.currentCell ).some( function( cell ) { return !unit.canStep( cell ); } );
            let rivals = unit.getVisibleCells().filter( function( cell ) { return cell.currentUnit && team.isRival( cell.currentUnit ); } );
            if ( rivals.length === 0 ) continue;
            orders.set( unit, team.getBest( [ unit.currentCell, ...Team.getFreeCells( unit.currentCell ).filter( function( cell ) { return !cell.currentUnit; } ) ], function( cell ) {
                /* A unit may not be able to go everywhere at once, if the module says so: in such a case it stays where it is. Next to a rival, that is worse than any step */
                let nextCell = cell === unit.currentCell || unit.canStep( cell ) ? cell : unit.currentCell;
                function getSafety( cell ) { return Math.min( ...rivals.map( function( rival ) { return team.getDistance( cell, rival ); } ) ) + 0.1*Team.getFreeCells( cell ).length; }
                if ( !mustWait ) return getSafety( cell );
                return getSafety( nextCell ) + 0.01*getSafety( cell ) - ( nextCell === unit.currentCell && getSafety( nextCell ) < 2 ? 1 : 0 );
            } ) );
        }
        return orders;
    },
    "Rush": function( team ) { // Each unit takes the shortest way towards the closest rival, and it attacks //
        let orders = new globalThis.Map(), takenCells = new Set();
        for ( let unit of team.units ) {
            let targetCell = team.getBest( team.knownRivals.keys(), function( cell ) { return -team.getDistance( unit.currentCell, cell ); } ) || team.getUnexploredCell( unit, takenCells );
            let isNear = targetCell && unit.currentCell.getAdjacentCells().includes( targetCell );
            let cell = !targetCell ? null : isNear ? targetCell : team.getStepTowards( unit, targetCell, takenCells );
            if ( !cell ) continue;
            if ( !isNear ) takenCells.add( cell );
            orders.set( unit, cell );
        }
        return orders;
    },
    "Surround": function( team ) { // One unit attacks, the others close the ways out or attack from the other sides //
        let orders = new globalThis.Map(), takenCells = new Set(), freeUnits = new Set( team.units );
        function order( unit, cell ) {
            orders.set( unit, cell );
            freeUnits.delete( unit );
            takenCells.add( cell );
        }

        // Choose the closest rival, together with those next to it //
        let targetCell = team.getBest( team.knownRivals.keys(), function( cell ) {
            return -team.units.reduce( function( sum, unit ) { return sum + team.getDistance( unit.currentCell, cell ); }, 0 );
        } );
        if ( !targetCell ) return teamPlans.Rush( team ); // look for them
        let group = [ targetCell ];
        for ( let cell of group ) {
            group.push( ...cell.getAdjacentCells().filter( function( cell ) { return team.knownRivals.has( cell ) && !group.includes( cell ); } ) );
        }
        /* A rival in sight can leave only through the cells where it can go at once */
        let exits = new Set( group.flatMap( function( rivalCell ) {
            return Team.getFreeCells( rivalCell ).filter( function( cell ) { return !cell.currentUnit && ( !team.isInSight( rivalCell ) || team.knownRivals.get( rivalCell ).canStep( cell ) ); } );
        } ) );
        function countExits( unit ) { return Team.getFreeCells( unit.currentCell ).filter( function( cell ) { return exits.has( cell ); } ).length; }

        // Each rival is attacked by whoever could close the fewest exits //
        for ( let cell of group ) {
            let attacker = team.getBest( [ ...freeUnits ].filter( function( unit ) { return unit.currentCell.getAdjacentCells().includes( cell ); } ), function( unit ) { return -countExits( unit ) - ( unit.canStep( cell ) ? 0 : 10 ); } );
            if ( attacker ) order( attacker, cell );
        }

        // The exits farther from the attackers are closed first //
        let attackers = [ ...orders.keys() ];
        let sortedExits = [ ...exits ].map( function( cell ) {
            return { cell: cell, value: team.rng.next() + attackers.reduce( function( sum, unit ) { return sum + cell.distanceFrom( unit.currentCell ); }, 0 ) };
        } ).sort( function( a, b ) { return b.value - a.value; } );
        for ( let { cell } of sortedExits ) {
            let blocker = team.getBest( [ ...freeUnits ].filter( function( unit ) { return unit.currentCell.getAdjacentCells().includes( cell ); } ), function( unit ) { return -countExits( unit ) - ( unit.canStep( cell ) ? 0 : 10 ); } );
            if ( blocker ) order( blocker, cell );
        }

        // The others go around, one for each side. Their way must not cross the rivals //
        let sideDistances = new globalThis.Map(); // map: side → map from cell ID to its distance
        exits.forEach( function( exit ) {
            Team.getFreeCells( exit ).forEach( function( side ) {
                if ( !exits.has( side ) && !group.includes( side ) && !sideDistances.has( side ) ) sideDistances.set( side, Team.getDistances( side, group ) );
            } );
        } );
        while ( freeUnits.size > 0 && sideDistances.size > 0 ) {
            let pairs = [ ...freeUnits ].flatMap( function( unit ) {
                return [ ...sideDistances ].map( function( [ side, distances ] ) { return { unit: unit, side: side, distances: distances }; } );
            } ).filter( function( pair ) { return pair.unit.currentCell.id in pair.distances; } );
            if ( pairs.length === 0 ) break;
            let { unit, side, distances } = team.getBest( pairs, function( pair ) { return -pair.distances[ pair.unit.currentCell.id ]; } );
            for ( let otherSide of [ ...sideDistances.keys() ] ) {
                if ( otherSide.distanceFrom( side ) < 2 ) sideDistances.delete( otherSide );
            }
            let cell = team.getBest( [ unit.currentCell, ...Team.getFreeCells( unit.currentCell ).filter( function( cell ) {
                return !cell.currentUnit && !takenCells.has( cell ) && cell.id in distances;
            } ) ], function( cell ) { return -distances[ cell.id ]; } );
            order( unit, cell );
        }
        for ( let unit of freeUnits ) {
            let cell = team.getStepTowards( unit, targetCell, takenCells );
            if ( cell ) order( unit, cell );
        }
        return orders;
    },
    "Guard": function( team ) { // Nobody goes anywhere. Each unit in danger is defended by a friend, better if the friend is safe //
        let orders = new globalThis.Map(), defendedUnits = new Set();
        function isInDanger( unit ) { return unit.currentCell.getAdjacentCells().some( function( cell ) { return team.knownRivals.has( cell ); } ); }
        let safeUnits = team.units.filter( function( unit ) { return !isInDanger( unit ); } );
        let otherUnits = team.units.filter( isInDanger );
        for ( let unit of [ ...safeUnits, ...otherUnits ] ) {
            if ( defendedUnits.has( unit ) ) continue; // two units that defend each other would be a loop
            let friend = otherUnits.find( function( friend ) { return !defendedUnits.has( friend ) && !orders.has( friend ) && unit.currentCell.getAdjacentCells().includes( friend.currentCell ); } );
            if ( !friend ) continue;
            defendedUnits.add( friend );
            orders.set( unit, friend.currentCell );
        }
        return orders;
    }
});
