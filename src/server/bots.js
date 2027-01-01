"use strict";

// Computer players. They run next to the server, but they play by the same rules as any other player:
// they receive the GameInit and RoundResult messages meant for them, and they answer with commands.
// This file depends on utils.js and neuralNetwork.js only: it must never refer to the classes in domain.js.

// CLASSES //

class Bot { // A computer player. It decides the next step of its units according to what they see //
    // INSTANCE PROPERTIES //
    type;          // type of this bot: a value of Bot.Type
    rng;           // random number generator of this bot
    mapConfig;     // configuration of the map: { length, shape, diameter, degreesOfFreedom }
    holeCells = {}; // set: cellId → true (holes known so far, in local coordinates)
    unitsByCell;   // map: cellId → visible unit, according to the last round
    events;        // list of the events of the last round
    headings = {}; // map: unitId → heading of its last step, for the units that keep marching. A heading is a number of sextants (0–5) in clockwise order
    unitProperties; // what the units have in this module: map: name → { values, isDirection }
    playerProperties; // what the players have in this module: map: name → { title, initial, levels }
    playerStats;   // what this bot knows about itself, according to the last round: see RoundResult
    network;       // neural network that decides the steps of the units, for the trained players only

    // STATIC PROPERTIES //
    static Type = Object.freeze({ /* There is no bot for the passive players, because the units without a command hold anyway */
        "Fugitive":   "Fugitive",   /* it flees away as soon as an enemy becomes visible, then it keeps marching */
        "Solitary":   "Solitary",   /* it flees away as soon as an enemy becomes visible, but it stays still otherwise */
        "Retiring":   "Retiring",   /* it steps back as soon as an enemy gets closeby, but it stays still otherwise */
        "Defensive":  "Defensive",  /* it attacks as soon as an enemy gets closeby, but it stays still otherwise */
        "Aggressive": "Aggressive", /* it attacks as soon as an enemy becomes visible, but it stays still otherwise */
        "Hunter":     "Hunter",     /* it attacks as soon as an enemy becomes visible, but it walks randomly otherwise */
        "Marching":   "Marching",   /* it marches in a random direction */
        "Drunkard":   "Drunkard",   /* it walks randomly */
        "Trained":    "Trained"     /* it does what a neural network has learnt */
    });
    static observedOffsets = [ /* The cells around a unit that are observed by the neural network */
        [0,1], [1,0], [1,-1], [0,-1], [-1,0], [-1,1],
        [-1,2], [0,2], [1,1], [2,0], [2,-1], [2,-2], [1,-2], [0,-2], [-1,-1], [-2,0], [-2,1], [-2,2]
    ];

    // CONSTRUCTOR //
    constructor( type, seed, gameInit, getLayersOfModel ) { // The last argument is a function, because only the trained players need a model //
        console.assert( Bot.Type[ type ] && Number.isInteger( seed ) && gameInit, "Invalid argument found on constructor", type, seed, gameInit );
        this.type = type;
        this.rng = new SeededRandom( seed );
        this.mapConfig = gameInit.mapConfig;
        this.unitProperties = gameInit.module.unitProperties;
        this.playerProperties = gameInit.module.playerProperties;
        this.rememberHoles( gameInit.holeCells );
        if ( type === Bot.Type.Trained ) this.network = new NeuralNetwork( getLayersOfModel() );
    }

    // FUNCTIONS //
    static getTurnsNumber( headingA, headingB ) { // Gets the number of turns between two headings //
        console.assert( Number.isInteger(headingA) && Number.isInteger(headingB), "Invalid argument found on function", headingA, headingB );
        let turnsNumber = Math.abs( headingA - headingB );
        return Math.min( turnsNumber, 6 - turnsNumber );
    }

    // METHODS //
    getCommands( roundResult ) { // Gets the commands for the next round. The units without a command will hold //
        console.assert( roundResult, "Null argument found on method", this, roundResult );
        this.rememberHoles( roundResult.visibleHoles );
        this.events = roundResult.events;
        this.playerStats = roundResult.playerStats;
        this.unitsByCell = {};
        for ( let i = 0; i < roundResult.visibleUnits.length; ++i ) {
            let unit = roundResult.visibleUnits[ i ];
            this.unitsByCell[ [unit.x,unit.y].toString() ] = unit;
        }

        // The captured units march in the same direction as their attacker //
        for ( let i = 0; i < roundResult.events.length; ++i ) {
            let event = roundResult.events[ i ];
            if ( event.eventType === GameEvent.Type.Converted ) {
                this.headings[ event.unitId ] = this.headings[ event.attackerUnitId ];
            }
        }

        // Decide what to do with each unit //
        let commands = [], urgentCommands = [];
        for ( let i = 0; i < roundResult.visibleUnits.length; ++i ) {
            let unit = roundResult.visibleUnits[ i ];
            let targetCell = unit.isFriendly ? this.chooseTargetCell( unit ) : null;
            if ( targetCell ) {
                let isUrgent = this.getEnemies( this.getVisibleCells( unit ) ).length > 0;
                ( isUrgent ? urgentCommands : commands ).push( { unitId: unit.unitId, commandType: "Move", targetX: targetCell.x, targetY: targetCell.y } );
            }
        }
        commands.unshift( ...urgentCommands );

        // The module may limit how many units can go. Whoever does not see any enemy stays, but the trained players must have learnt it by themselves //
        let ordersLimit = this.type === Bot.Type.Trained ? null : this.playerStats?.ordersLimit;
        return commands.slice( 0, ordersLimit ?? commands.length );
    }
    rememberHoles( cellIds ) { // Adds some holes to those known already //
        console.assert( cellIds, "Null argument found on method", this, cellIds );
        for ( let i = 0; i < cellIds.length; ++i ) {
            this.holeCells[ cellIds[ i ] ] = true;
        }
    }
    chooseTargetCell( unit ) { // Chooses the cell that a unit should go to, or null if it should hold //
        console.assert( unit, "Null argument found on method", this, unit );
        let adjacentCells = this.getAdjacentCells( unit );
        let adjacentEnemies = this.getEnemies( adjacentCells );
        let visibleEnemies = this.getEnemies( this.getVisibleCells( unit ) );
        switch( this.type ) {
            case Bot.Type.Fugitive:
                return visibleEnemies.length > 0 ? this.flee( unit, adjacentCells, visibleEnemies ) : this.march( unit, adjacentCells );
            case Bot.Type.Solitary:
                return visibleEnemies.length > 0 ? this.flee( unit, adjacentCells, visibleEnemies ) : null;
            case Bot.Type.Retiring:
                return adjacentEnemies.length > 0 ? this.flee( unit, adjacentCells, adjacentEnemies ) : null;
            case Bot.Type.Defensive:
                return adjacentEnemies[ 0 ] || null;
            case Bot.Type.Aggressive:
                return visibleEnemies[ 0 ] || null;
            case Bot.Type.Hunter:
                return visibleEnemies[ 0 ] || this.getRandomCell( adjacentCells );
            case Bot.Type.Marching:
                return this.march( unit, adjacentCells );
            case Bot.Type.Drunkard:
                // 40% of the times it holds //
                return this.rng.next() < 0.4 ? null : this.getRandomCell( adjacentCells );
            case Bot.Type.Trained:
                return this.followNetwork( unit );
        }
    }
    flee( unit, adjacentCells, enemies ) { // Gets the adjacent cell that is the farthest away from all the given enemies, or null if there is none //
        console.assert( unit && adjacentCells && enemies, "Null argument found on method", this, unit, adjacentCells, enemies );
        let bot = this;
        let farthestCell = null;
        let maxDistance = 0;
        adjacentCells.forEach( function( cell ) {
            let distance = 0;
            enemies.forEach( function( enemy ) {
                distance += getDistance( cell.x, cell.y, enemy.x, enemy.y, bot.mapConfig.length, bot.mapConfig.shape );
            } );
            if ( maxDistance < distance ) {
                maxDistance = distance;
                farthestCell = cell;
            }
        } );
        if ( farthestCell ) this.headings[ unit.unitId ] = farthestCell.heading;
        return farthestCell;
    }
    march( unit, adjacentCells ) { // Gets the next cell in the direction of the last step, or a random one if this unit has never moved //
        console.assert( unit && adjacentCells, "Null argument found on method", this, unit, adjacentCells );
        let heading = this.headings[ unit.unitId ];
        let nextCell;
        if ( heading === undefined ) {
            nextCell = this.getRandomCell( adjacentCells );
        } else {
            // Go around the holes by turning as little as possible //
            nextCell = adjacentCells.sort( function( a, b ) {
                return Bot.getTurnsNumber( a.heading, heading ) - Bot.getTurnsNumber( b.heading, heading );
            } )[ 0 ] || null;
        }
        if ( nextCell ) this.headings[ unit.unitId ] = nextCell.heading;
        return nextCell;
    }
    followNetwork( unit ) { // Gets the adjacent cell chosen by the neural network, or null if it decides to hold //
        console.assert( unit, "Null argument found on method", this, unit );
        /* The network gives a score to each action: the first one is to hold, the others are the six headings in clockwise order */
        let probabilities = NeuralNetwork.getProbabilities( this.network.getOutputs( this.getObservation( unit ) ) );
        let action = 0;
        let threshold = this.rng.next();
        while ( action < probabilities.length - 1 && threshold >= probabilities[ action ] ) {
            threshold -= probabilities[ action ];
            ++action;
        }
        return this.getAdjacentCells( unit ).find( function( cell ) { return cell.heading === action - 1; } ) || null;
    }
    getObservation( unit ) { // Gets what a unit knows, as a list of numbers for the neural network //
        console.assert( unit, "Null argument found on method", this, unit );
        /* REMARK: the network has learnt this exact encoding, so it must always match BatchPlayer.observe(), used by the training, and python/minrts/observation.py. The tests compare them */
        let bot = this;
        let observedCellIds = this.getObservedCellIds( unit );
        let visibleCellIds = {};
        visibleCellIds[ observedCellIds[ 0 ] ] = true;
        this.getVisibleCells( unit ).forEach( function( cell ) {
            visibleCellIds[ [cell.x,cell.y].toString() ] = true;
        } );

        // Find the cells targeted during the last round. A unit does not know the intents of the enemies that it cannot see by itself //
        let friendlyTargets = {};
        let enemyTargets = {};
        let lastDirection = null;
        let unitIdToEvent = {};
        this.events.forEach( function( event ) { unitIdToEvent[ event.unitId ] = event; } );
        for ( let cellId in this.unitsByCell ) {
            let otherUnit = this.unitsByCell[ cellId ];
            let event = unitIdToEvent[ otherUnit.unitId ];
            if ( !event ) continue;
            if ( otherUnit.unitId === unit.unitId ) lastDirection = event.direction;
            if ( otherUnit.isFriendly ) {
                friendlyTargets[ [event.toX,event.toY].toString() ] = true;
            } else if ( visibleCellIds[ cellId ] && observedCellIds.includes( cellId ) ) {
                enemyTargets[ [event.toX,event.toY].toString() ] = true;
            }
        }

        // Describe each cell with seven numbers: empty, friendly unit, enemy unit, hole, fog, targeted by a friendly unit, targeted by an enemy //
        let observation = [];
        observedCellIds.forEach( function( cellId ) {
            let isHole = bot.holeCells[ cellId ];
            let isVisible = !isHole && visibleCellIds[ cellId ];
            let cellUnit = bot.unitsByCell[ cellId ];
            observation.push(
                isVisible && !cellUnit,
                isVisible && cellUnit && cellUnit.isFriendly,
                isVisible && cellUnit && !cellUnit.isFriendly,
                isHole,
                !isHole && !isVisible,
                isVisible && friendlyTargets[ cellId ],
                isVisible && enemyTargets[ cellId ]
            );
        } );

        // Describe the last step of this unit with seven more numbers: either it held, or its heading //
        let lastHeading = orderedDirValues.indexOf( lastDirection );
        for ( let heading = -1; heading < 6; ++heading ) {
            observation.push( heading === lastHeading );
        }

        // Describe the properties of the units in sight, if the module has any, with one more number for each value and for each cell //
        for ( let name in this.unitProperties ) {
            observedCellIds.forEach( function( cellId ) {
                let cellUnit = visibleCellIds[ cellId ] && bot.unitsByCell[ cellId ];
                bot.unitProperties[ name ].values.forEach( function( value ) { observation.push( cellUnit && cellUnit.properties[ name ] === value ); } );
            } );
        }

        // Describe the properties of this player, if the module has any //
        if ( Object.keys( this.playerProperties ).length > 0 ) observation.push( ...getLevelsOfProperties( this.playerStats.properties, this.playerProperties, this.playerStats.playerUnitCount ) );
        return observation.map( function( isTrue ) { return isTrue ? 1 : 0; } );
    }
    getObservedCellIds( position ) { // Gets the IDs of the cells up to two steps away: first the given one, then each ring in clockwise order //
        console.assert( position, "Null argument found on method", this, position );
        let cellIds = [ [position.x,position.y].toString() ];
        for ( let i = 0; i < Bot.observedOffsets.length; ++i ) {
            let offset = Bot.observedOffsets[ i ];
            cellIds.push( getCanonicalCoords( position.x + offset[ 0 ], position.y + offset[ 1 ], this.mapConfig.length, this.mapConfig.shape ).toString() );
        }
        return cellIds;
    }
    getRandomCell( cells ) { // Gets a random cell, or null if there is none //
        console.assert( cells, "Null argument found on method", this, cells );
        return cells[ Math.floor( this.rng.next() * cells.length ) ] || null;
    }
    getEnemies( cells ) { // Gets the units that can be captured in the given cells. The neutral ones are included //
        console.assert( cells, "Null argument found on method", this, cells );
        let bot = this;
        return cells.map( function( cell ) {
            return bot.unitsByCell[ [cell.x,cell.y].toString() ];
        } ).filter( function( unit ) {
            return unit && !unit.isFriendly;
        } );
    }
    getAdjacentCells( position ) { // Gets the cells next to the given position as a list of { x, y, heading }. Holes are excluded //
        console.assert( position, "Null argument found on method", this, position );
        let adjacentCells = [];
        for ( let heading = 0; heading < 6; ++heading ) {
            let increment = Compass.rotateByMultipleSextants( 0, 1, heading );
            let coords = getCanonicalCoords( position.x + increment[ 0 ], position.y + increment[ 1 ], this.mapConfig.length, this.mapConfig.shape );
            if ( !this.holeCells[ coords.toString() ] ) {
                adjacentCells.push( { x: coords[ 0 ], y: coords[ 1 ], heading: heading } );
            }
        }
        return adjacentCells;
    }
    getVisibleCells( unit ) { // Gets the cells that a unit can see, without itself. The closest ones come first //
        console.assert( unit, "Null argument found on method", this, unit );
        /* REMARK: a bot knows what all its units see, but each unit reacts to what it sees by itself */
        let bot = this;
        let visibleCells = {};
        let { cells } = lookAround( unit.x, unit.y, unit.sight, unit.sightDirections, function( cellId ) { return bot.holeCells[ cellId ]; }, this.mapConfig.length, this.mapConfig.shape );
        cells.slice( 1 ).forEach( function( coords ) { visibleCells[ coords.toString() ] = { x: coords[ 0 ], y: coords[ 1 ] }; } );
        unit.revealedCells.forEach( function( cellId ) {
            let coords = cellId.split( "," ).map( Number );
            visibleCells[ cellId ] = { x: coords[ 0 ], y: coords[ 1 ] };
        } );
        return Object.values( visibleCells );
    }
}
