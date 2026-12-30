"use strict";

// Server (domain.js): Game     Map     Cell     Unit     Round     Intent     Gamer      Rule
// Client:             Play     Board   Position Piece    Order     Command    Pathfinder
// Shared (utils.js):  Compass  Faction GameEvent         SeededRandom

// The map must be isotropic ( = no special directions ) and homogeneous ( = no special places ) so to make the game as fair as possible

// CLASSES //

class Cell { // Represents an internal cell of some map. Only cells can be occupied or visited by units //
    // INSTANCE PROPERTIES //
    parentMap; // reference to the parent map
    id;  // ID of this cell, depending on its coordinates
    x;   // absolute coordinate X of this cell in the parent map
    y;   // absolute coordinate Y of this cell in the parent map
    isHole; // true if (and only if) this cell is a hole in the map. Holes cannot be occupied by units
    currentUnit; // a reference to some unit that is occupying this cell
    visitingPlayers = {}; // map from player ID to true; contains the players that had visibility over this cell (or this hole) in the past
    #adjacentCells; // list of all the adjacent cells, starting from the North direction in clockwise order
    #sights = []; // list: number of steps → what can be seen from this cell, as { cells, holes }

    // CONSTRUCTOR //
    constructor( map, id, x, y ) {
        console.assert( map && id && Number.isInteger(x) && Number.isInteger(y), "Null argument found on constructor", map, id, x, y );
        this.parentMap = map;
        this.id = id;
        this.x = x;
        this.y = y;
        this.isHole = isHole( x, y, map.degreesOfFreedom );
    }

    // METHODS //
    distanceFrom( that ) { // Delegates to shared getDistance in utils.js //
        console.assert( that && Number.isInteger(that.x) && Number.isInteger(that.y), "Null argument found on method", this, that );
        return getDistance( this.x, this.y, that.x, that.y, this.parentMap.length, this.parentMap.shape );
    }
    getSextantOf( that ) { // Returns the sextant of the given cell in respect to this cell //
        console.assert( that && Number.isInteger(that.x) && Number.isInteger(that.y), "Null argument found on method", this, that );
        let cellCoords = this.parentMap.getCanonicalCoords( that.x - this.x, that.y - this.y );
        let deltaX = cellCoords[ 0 ];
        let deltaY = cellCoords[ 1 ];
        return Compass.getSextant( deltaX, deltaY );
    }
    setCurrentUnit( unit ) { // Sets a unit in this cell //
        console.assert( unit, "Null argument found on method", this, unit );
        console.assert( unit.currentCell === this, "The unit is not currently placed on this cell", this, unit );
        this.currentUnit = unit;
    }
    removeCurrentUnit() { // Removes the unit from this cell //
        this.currentUnit = null;
    }
    getVisibleCells( steps ) { // Gets an array containing all the cells that can be seen from this cell, itself included, within a number of steps. Holes block the view //
        return this.#getSight( steps ).cells;
    }
    getVisibleHoles( steps ) { // Gets an array containing all the holes that can be seen from this cell, but not behind another hole. Those next to this cell are always known //
        return this.#getSight( steps ).holes;
    }
    #getSight( steps ) { // Finds what can be seen from this cell //
        console.assert( Number.isInteger(steps) && steps >= 0, "Invalid argument found on method", this, steps );
        /* This is calculated once only, so the holes of the map must not change after the start of the game */
        if ( !this.#sights[ steps ] ) {
            let cells = new Set( [ this ] ), holes = new Set();
            let lastCells = [ this ];
            for ( let step = 1; step <= Math.max( steps, 1 ); ++step ) {
                let nextCells = [];
                for ( let cell of lastCells ) {
                    for ( let adjacentCell of cell.getAdjacentCells() ) {
                        if ( adjacentCell.isHole ) {
                            holes.add( adjacentCell );
                        } else if ( step <= steps && !cells.has( adjacentCell ) ) {
                            cells.add( adjacentCell );
                            nextCells.push( adjacentCell );
                        }
                    }
                }
                lastCells = nextCells;
            }
            this.#sights[ steps ] = { cells: [ ...cells ], holes: [ ...holes ] };
        }
        return this.#sights[ steps ];
    }
    getAdjacentCells() { // Gets an ordered array containing all the adjacent cells, including holes. The order is clockwise and is starting from the North sextant //
        if ( !this.#adjacentCells ) {
            this.#adjacentCells = this.getCellsWithDistance( 1 );
        }
        return this.#adjacentCells;
    }
    getCellsWithDistance( distance ) { // Gets an ordered array containing all the cells having a given distance from this cell. The order is clockwise, starting from the North sextant //
        console.assert( Number.isInteger(distance) && distance > 0, "Null argument found on method", this, distance );
        // Initialise some variables //
        let cells = [], cell;

        // North Sextant //
        for ( let x = -distance + 1; x <= 0; ++x ) {
            cell = this.parentMap.getCell( this.x + x, this.y + distance );
            cells.push( cell );
        }

        // North-East Sextant //
        for ( let x = 1; x <= distance; ++x ) {
            cell = this.parentMap.getCell( this.x + x, this.y + distance - x );
            cells.push( cell );
        }

        // South-East Sextant //
        for ( let y = -1; y >= -distance; --y ) {
            cell = this.parentMap.getCell( this.x + distance, this.y + y );
            cells.push( cell );
        }

        // South Sextant //
        for ( let x = distance - 1; x >= 0; --x ) {
            cell = this.parentMap.getCell( this.x + x, this.y - distance );
            cells.push( cell );
        }

        // South-West Sextant //
        for ( let x = -1; x >= -distance; --x ) {
            cell = this.parentMap.getCell( this.x + x, this.y - distance - x );
            cells.push( cell );
        }

        // North-West Sextant //
        for ( let y = 1; y <= distance; ++y ) {
            cell = this.parentMap.getCell( this.x - distance, this.y + y );
            cells.push( cell );
        }

        // Return the ordered cells //
        return cells;
    }
}

class Map { // A map is composed by cells in a tabular grid, forming rows and columns. The cells are tiling the map. Some cells are "canonical", while the rest are repetitions of the cells //
    // INSTANCE PROPERTIES //
    length; // length of this map
    shape;  // shape of this map
    degreesOfFreedom; // max degrees of freedom of the units on this map
    diameter;   // diameter of the part of the map that contains the cells and their borders
    totalCells; // total cells present in this map
    defaultUnitCount; // default number of units that can be contained in this map
    cells = {}; // map from cell ID to cell; contains all the cells in the map

    // STATIC PROPERTIES //
    static Shape = MapShape; // shapes of the maps. They are shared with the client: see utils.js
    static DegreesOfFreedom = MapDegreesOfFreedom; // degrees of freedom of the maps. They are shared with the client: see utils.js

    // CONSTRUCTOR //
    constructor( length = 9, shape = Map.Shape.Hexagon, degreesOfFreedom = Map.DegreesOfFreedom.Six ) {
        console.assert( Number.isInteger(length) && length > 1 && shape && degreesOfFreedom, "Null arguments on constructor", length, shape, degreesOfFreedom );
        // Instantiate some properties //
        this.length = length;
        this.shape = shape;
        this.degreesOfFreedom = degreesOfFreedom;

        // Apply different logic depending on the shape of this map //
        switch( this.shape ) {
            case Map.Shape.Hexagon:
                this.diameter = 2*this.length - 1;
                this.totalCells = 3*this.length*this.length - 3*this.length + 1;
                break;
            default: /*Map.Shape.Rhombus*/
                this.diameter = 2*this.length - 1;
                this.totalCells = this.diameter*this.diameter;
                break;
        }

        // Set the default number of units for this map //
        switch( degreesOfFreedom ) {
            case Map.DegreesOfFreedom.Three:
                this.defaultUnitCount = this.totalCells*2/3;
                break;
            case Map.DegreesOfFreedom.Four:
                this.defaultUnitCount = this.totalCells*3/4;
                break;
            case Map.DegreesOfFreedom.Five:
                this.defaultUnitCount = this.totalCells*6/7;
                break;
            default: // Map.DegreesOfFreedom.Six
                this.defaultUnitCount = this.totalCells;
                break;
        }
        this.defaultUnitCount = Math.floor( this.defaultUnitCount/14 )*2 + 1; // always an odd number

        // Instantiate all the cells //
        for ( let y = -this.length; y <= this.length; ++y ) {
            for ( let x = -this.length; x <= this.length; ++x ) {
                this.getCell( x, y );
            }
        }

        // No player can start the game from a hole //
        this.getStartingCells().forEach( function( cell ) {
            cell.isHole = false;
        } );
    }

    // METHODS //
    getCanonicalCoords( x, y ) { // Gets the canonical coordinates of a cell given some absolute coordinates //
        return getCanonicalCoords( x, y, this.length, this.shape );
    }
    getCell( x, y ) { // Gets the cell having the given absolute coordinates //
        console.assert( Number.isInteger(x) && Number.isInteger(y), "Null argument found on method", this, x, y );
        // Retrieve the cell //
        let cellCoords = this.getCanonicalCoords( x, y );
        let cellId = cellCoords.toString();
        let cell = this.cells[ cellId ];

        // If not found, instantiate a new cell //
        if ( !cell ) {
            cell = new Cell(
                /*map*/ this,
                /*id*/  cellId,
                /*x*/   cellCoords[ 0 ],
                /*y*/   cellCoords[ 1 ]
            );
        }

        // Put the cell in the map of cells //
        this.cells[ cellId ] = cell;

        // Return the cell //
        return cell;
    }
    getRandomCell( rng ) { // Gets a random cell (holes excluded) in the map //
        console.assert( rng, "Null argument found on method", this, rng );
        let isSearching = true;
        let randomCell;
        while ( isSearching ) {
            let random_x = Math.floor( rng.next()*this.diameter );
            let random_y = Math.floor( rng.next()*this.diameter );
            randomCell = this.getCell( random_x, random_y );
            if ( randomCell && !randomCell.isHole ) isSearching = false;
        }
        return randomCell;
    }
    getRandomEmptyCell( rng ) { // Gets a random empty cell (holes excluded) in the map //
        console.assert( rng, "Null argument found on method", this, rng );
        let isSearching = true;
        let randomCell;
        while ( isSearching ) {
            randomCell = this.getRandomCell( rng );
            if ( !randomCell.currentUnit ) isSearching = false;
        }
        return randomCell;
    }
    isValidCanonicalPosition( x, y ) { // Returns true if the coordinates are canonical, that is inside the map //
        return isValidCanonicalPosition( x, y, this.length, this.shape );
    }
    getStartingCells() { // Gets the starting cell of each player //
        /* To set the starting positions, we must first find what is the max possible distance of a cell from the center of the map */
        let max;
        let startX;
        let startY;
        switch( this.shape ) {
            case Map.Shape.Hexagon:
                /* The max distance of a cell from the center of the map is this.length - 1, along any direction */
                /* You can set max 3 players with max distance from each other; it is not possible to evenly position 6 players at each corner since some of them will be adjacent to some other */
                /* The starting position are such that they are compatible with holes */
                max = this.length - 1;
                startX = Math.ceil( max/2 );
                startY = 0;
                return [
                    this.getCell( startX, startY ), /* this is the max distance in the North-East sextant */
                    this.getCell( -(startX+startY), startX ), /* this is the previous position, rotated by 120 degrees */
                    this.getCell( startY, -(startX+startY) )  /* this is the previous position, rotated again by 120 degrees */
                ];
            default: /*Map.Shape.Rhombus*/
                /* The max distance of a cell from the center of the map is this.length - 1 + Math.floor( (this.length+1)/3 ), along the North-East/South-West direction */
                /* You can set max 2 players with max distance from each other */
                max = this.length - 1 + Math.floor( (this.length+1)/3 );
                startX = Math.ceil( max/4 );
                startY = Math.floor( max/4 );
                return [
                    this.getCell(  startX,  startY ),
                    this.getCell( -startX, -startY )
                ];
        }
    }
    getStartingRotations() { // Gets the rotation (0–5) for each player's local coordinate frame //
        switch( this.shape ) {
            case Map.Shape.Hexagon:
                /* The starting cells are rotated by 120 degrees, that is two sextants */
                return [ 0, 2, 4 ];
            default: /*Map.Shape.Rhombus*/
                /* The starting cells are rotated by 180 degrees, that is three sextants */
                return [ 0, 3 ];
        }
    }
    getSnowflakeSymmetryCells( x, y ) { // Gets all the cells that are symmetric to the one at the given coordinates, without repetitions //
        console.assert( Number.isInteger(x) && Number.isInteger(y), "Invalid argument found on method", this, x, y );
        let coords = getSnowflakeSymmetryCoords( x, y );
        let byId = {}, out = [];
        for ( let i = 0; i < coords.length; ++i ) {
            let cell = this.getCell( coords[i][0], coords[i][1] );
            if ( !byId[ cell.id ] ) {
                byId[ cell.id ] = true;
                out.push( cell );
            }
        }
        return out;
    }
    areNonHoleCellsConnected() { // BFS over non-hole cells; returns true iff they form a single connected component //
        // Find a seed cell and count non-hole cells in one pass //
        let seed = null, totalNonHole = 0;
        for ( let cellId in this.cells ) {
            let cell = this.cells[ cellId ];
            if ( !cell.isHole ) {
                ++totalNonHole;
                if ( !seed ) seed = cell;
            }
        }
        if ( !seed ) return true; // vacuously connected
        // BFS using getCellsWithDistance(1) — it returns all 6 neighbours regardless of cache state and regardless of hole status, which we filter here //
        let visited = {};
        visited[ seed.id ] = true;
        let queue = [ seed ], head = 0, reached = 1;
        while ( head < queue.length ) {
            let cell = queue[ head++ ];
            let neighbours = cell.getCellsWithDistance( 1 );
            for ( let i = 0; i < neighbours.length; ++i ) {
                let n = neighbours[ i ];
                if ( !n.isHole && !visited[ n.id ] ) {
                    visited[ n.id ] = true;
                    queue.push( n );
                    ++reached;
                }
            }
        }
        return reached === totalNonHole;
    }
}

class Unit { // Represents a unit in the map. Units belong to players and can move around in the map //
    /* REMARK: a unit does not remember its past. What happened during the last round is in Game.lastRound */

    // INSTANCE PROPERTIES //
    id; // ID of this unit: it is an emoticon, also used as its label. Automatically assigned
    parentGame; // reference to the parent game
    currentPlayer; // the player that is currently owning this unit
    currentCell; // the cell currently occupied by this unit
    currentIntent; // the current intent of this unit, or null if it has been processed already
    sight; // number of steps that this unit can see
    direction = null; // where this unit looks: a Step.Direction, or null if it has never chosen any
    revealedCells = []; // list of the cells that this unit knows only because somebody there has just stopped it

    // CONSTRUCTOR //
    constructor( game, player, cell ) {
        console.assert( game && player && cell, "Null argument found on constructor", game, player, cell );
        console.assert( !cell.currentUnit, "The cell is occupied by a unit already", game, player, cell );
        console.assert( !cell.isHole, "The cell occupied by the unit is a hole", game, player, cell );
        this.parentGame = game;
        this.currentPlayer = player;
        this.currentCell = cell;
        this.currentCell.setCurrentUnit( this );
        this.id = game.getFreshRandomEmoji();
        this.sight = game.sight.getSteps( this, null );
    }

    // METHODS //
    look( round ) { // Updates what this unit can see, after a round //
        console.assert( round, "Null argument found on method", this, round );
        /* A unit that has just been captured forgets what it was doing */
        let intent = round.conversions[ this.id ] ? null : round.intents[ this.id ];
        this.sight = this.parentGame.sight.getSteps( this, intent || null );
        this.revealedCells = intent && intent.outcome === Intent.Outcome.Denied ? this.#getRevealedCells( round, intent.step.nextCell ) : [];
    }
    #getRevealedCells( round, targetCell ) { // Gets the cells of whoever has stopped this unit, if they are out of its sight //
        console.assert( round && targetCell, "Null argument found on method", this, round, targetCell );
        /* They are at most two steps away, so with a longer sight there is nothing to add. Whoever is turning has not been stopped by anybody */
        if ( this.sight >= 2 || round.intents[ this.id ].denyReason === Intent.DenyReason.Turning ) return [];

        /* FAIRNESS: a player knows who has stopped its units, whatever the sight is. It is whoever is in the targeted cell, or whoever else wanted that cell if it is empty. If this unit
        was attacking, it is also any other player that wanted the same target. ZERO-KNOWLEDGE: whoever was captured, was turning, or was going around in a circle had no effect on this unit, so it stays unknown */
        let thisUnit = this;
        let blockers = round.intents[ this.id ].denyReason === Intent.DenyReason.CircularLoop ? [] : round.getIntentsTowards( targetCell ).filter( function( intent ) {
            if ( intent.denyReason === Intent.DenyReason.Turning ) return false;
            if ( !targetCell.currentUnit ) return true;
            return intent.unit.currentPlayer !== thisUnit.currentPlayer && !round.conversions[ intent.unit.id ] && intent.denyReason !== Intent.DenyReason.CircularLoop;
        } );
        let visibleCells = this.currentCell.getVisibleCells( this.sight );
        let cells = [ targetCell, ...blockers.map( function( intent ) { return intent.unit.currentCell; } ) ];
        return [ ...new Set( cells ) ].filter( function( cell ) { return !cell.isHole && !visibleCells.includes( cell ); } );
    }
    getVisibleCells() { // Gets an array containing all the cells that this unit can see //
        let cells = this.currentCell.getVisibleCells( this.sight );
        return this.revealedCells.length > 0 ? [ ...cells, ...this.revealedCells ] : cells;
    }
    getVisibleHoles() { // Gets an array containing all the holes that this unit can see //
        return this.currentCell.getVisibleHoles( this.sight );
    }
    getTurnsTowards( cell ) { // Gets how many sextants this unit should turn to look at an adjacent cell, from -2 to 3. They are positive in clockwise order //
        console.assert( cell && cell !== this.currentCell, "Invalid argument found on method", this, cell );
        if ( !this.direction ) return 0;
        let wantedDirection = new Step( this.currentCell, cell ).direction;
        return mathMod( orderedDirValues.indexOf( wantedDirection ) - orderedDirValues.indexOf( this.direction ), 6, -2 );
    }
    isInFront( cell ) { // Checks if an adjacent cell is in front of this unit. How many cells are in front is an option of the game //
        console.assert( cell, "Null argument found on method", this, cell );
        return 2*Math.abs( this.getTurnsTowards( cell ) ) <= this.parentGame.tuning.front;
    }
    turn( turnsNumber ) { // Turns this unit by some sextants, positive in clockwise order //
        console.assert( this.direction && Number.isInteger(turnsNumber), "Invalid argument found on method", this, turnsNumber );
        this.direction = rotateDirection( this.direction, turnsNumber );
    }
    setTargetIntent( cell ) { // Sets an intent on this unit to target a cell. Any previous intent on this unit for the current round is overwritten //
        console.assert( cell, "Null argument found on method", this, cell );
        let intent = new Intent( this, cell );
        this.parentGame.addIntent( intent );
    }
    setHoldIntent() { // Sets a hold intent on this unit. Any previous intent on this unit for the current round is overwritten //
        let intent = new Intent( this, this.currentCell );
        this.parentGame.addIntent( intent );
    }
    getSelectableCells() { // Gets an array containing all the cells that this unit can step into //
        return this.currentCell.getAdjacentCells().filter( function( cell ) { return !cell.isHole; } );
    }
    getClosestSelectableCell( targetCell ) { // Gets a selectable cell that is the closest to the given target cell //
        console.assert( targetCell && targetCell.id, "Null argument found on method", this, targetCell );
        let closestSelectableCell = this.currentCell;
        if ( closestSelectableCell.id !== targetCell.id) {
            let targetSextant = this.currentCell.getSextantOf( targetCell ), selectableCells = this.getSelectableCells();
            let minDistance = this.parentGame.map.diameter + 1, minTurnsNumber = 6;
            for ( let i = 0; i < selectableCells.length; ++i ) {
                let selectableCell = selectableCells[ i ];
                let distance = targetCell.distanceFrom( selectableCell );
                let selectableCellSextant = this.currentCell.getSextantOf( selectableCell );
                let turnsNumber = Compass.getTurnsNumber( selectableCellSextant, targetSextant );
                if ( minDistance > distance || (minDistance === distance && minTurnsNumber > turnsNumber) ) {
                    minDistance = distance;
                    minTurnsNumber = turnsNumber;
                    closestSelectableCell = selectableCell;
                }
            }
        }
        return closestSelectableCell;
    }
    move( cell ) { // Moves this unit to some cell //
        let nextCell = cell ? cell : this.currentIntent.step.nextCell;
        console.assert( nextCell, "Null argument found on method", this );
        console.assert( nextCell && !nextCell.currentUnit, "The cell is already occupied", this );
        this.currentCell.removeCurrentUnit();
        this.currentCell = nextCell;
        this.currentCell.setCurrentUnit( this );
    }
    defend( unit ) { // Makes this unit defend the escorted unit //
        let nextCell = this.currentIntent.step.nextCell;
        console.assert( unit, "Null argument found on method", this );
        console.assert( nextCell, "Unable to find the cell with the friendly unit to defend", this, unit );
        console.assert( nextCell && nextCell.currentUnit, "The cell to defend is not occupied by any unit", this, unit );
        // DO NOTHING //
    }
    convertTo( player, attackerIntent ) { // Converts this unit to the given player, because of the given intent of its attacker //
        console.assert( player && attackerIntent, "Null argument found on method", this, player, attackerIntent );
        if ( !this.parentGame.cheats[Game.Cheat.Invulnerable] ) {
            if ( this.currentIntent && this.currentIntent.outcome === Intent.Outcome.Pending ) {
                this.currentIntent.deniedBy( Intent.DenyReason.UnitConversion );
            }

            // Transfer ownership of this unit from a player to the other //
            this.currentPlayer.removeUnit( this );
            this.currentPlayer = player;
            this.currentPlayer.addUnit( this );
            attackerIntent.parentRound.conversions[ this.id ] = attackerIntent;
        }
    }
    hold() { // Makes this unit hold the current position //
        // DO NOTHING //
    }
}

class Round { // Represents one unit of time, during which all the units act at the same time //
    // INSTANCE PROPERTIES //
    roundNumber; // number of this round
    tuning; // the options of the rules, chosen by the host. See Round.DEFAULT_TUNING
    intents = {}; // map from unit ID to intent. It encloses all the intents that belong to this round
    conversions = {}; // map from unit ID to the intent of its attacker. It encloses all the units converted during this round
    #cellIdToIntents = null; // map from cell ID to the list of the intents that target it. It is calculated only once, at the end of the round

    // STATIC PROPERTIES //
    static DEFAULT_TUNING = Object.freeze({ // The rules in rules.js can be tuned by changing these numbers. What they mean is described in GameSettings.Option
        "majority": true, /* if false, all the orders of execution must agree */
        "front":    6,    /* number of cells in front of each unit: 1, 3, 5, or all of them */
        "turn":     3     /* number of sextants that a unit can turn in one round, from 1 to 3 */
    });

    // CONSTRUCTOR //
    constructor( roundNumber, tuning = {} ) {
        console.assert( Number.isInteger(roundNumber), "Null argument found on constructor", roundNumber );
        this.roundNumber = roundNumber;
        this.tuning = { ...Round.DEFAULT_TUNING, ...tuning };
    }

    // METHODS //
    getIntentsTowards( cell ) { // Gets the list of the intents that target a cell //
        console.assert( cell, "Null argument found on method", this, cell );
        if ( !this.#cellIdToIntents ) {
            this.#cellIdToIntents = {};
            for ( let unitId in this.intents ) {
                let intent = this.intents[ unitId ];
                ( this.#cellIdToIntents[ intent.step.nextCell.id ] ||= [] ).push( intent );
            }
        }
        return this.#cellIdToIntents[ cell.id ] || [];
    }
    completeRound( rules ) { // Completes this round by handling all the intents within, according to some rules //
        console.assert( rules && rules.length > 0, "Null argument found on method", this, rules );
        for ( let rule of rules ) {
            if ( rule instanceof Rule ) rule.resolve( this );
        }

        // Check that nothing was left behind //
        for ( let intentId in this.intents ) {
            let intent = this.intents[ intentId ];
            if ( intent.outcome === Intent.Outcome.Pending ) {
                console.assert( false, "Some intent was not satisfied during this round", intent);
                intent.deniedBy( Intent.DenyReason.UnforeseenConsequences );
            }
        }
    }
}

class Rule { // A rule decides the outcome of some of the intents of a round. The rules of the game are in rules.js //
    // INSTANCE PROPERTIES //
    name;    // name of this rule
    resolve; // function that receives a Round, and either grants or denies some of its pending intents

    // CONSTRUCTOR //
    constructor( name, resolve ) {
        console.assert( name && typeof resolve === "function", "Invalid argument found on constructor", name, resolve );
        this.name = name;
        this.resolve = resolve;
    }

    // FUNCTIONS //
    static read( text ) { // Gets the rules written in a file such as rules.js. If they are not valid, it throws an error //
        console.assert( typeof text === "string", "Invalid argument found on function", text );
        let rules = new Function( "Rule", "Sight", "Intent", text + "\nreturn gameRules;" )( Rule, Sight, Intent );
        if ( !Array.isArray( rules ) || !rules.some( function( rule ) { return rule instanceof Rule; } ) || !rules.every( function( rule ) { return rule instanceof Rule || rule instanceof Sight; } ) ) throw new Error( "gameRules must be a list of Rule and Sight" );
        if ( rules.filter( function( rule ) { return rule instanceof Sight; } ).length !== 1 ) throw new Error( "gameRules must contain exactly one Sight" );
        Rule.check( rules );
        return rules;
    }
    static check( rules ) { // Plays a few small games with random orders and different options. If the rules leave something undecided, it throws an error //
        console.assert( rules, "Null argument found on function", rules );
        let tunings = [ {}, { majority: false }, { front: 5, turn: 2 }, { front: 3 }, { front: 3, turn: 1, majority: false }, { front: 1 } ];
        for ( let seed = 1; seed <= 6; ++seed ) {
            let gamers = [ new Gamer( "P1", Gamer.Type.Passive ), new Gamer( "P2", Gamer.Type.Passive ), new Gamer( "P3", Gamer.Type.Passive ) ];
            let game = new Game( gamers, new Map( 4 ), Game.Pattern.Uniform, seed, rules, 1, tunings[ seed - 1 ] );
            game.playNextRound();
            for ( let i = 0; i < 40; ++i ) {
                for ( let unitId in game.units ) {
                    let cells = [ game.units[ unitId ].currentCell, ...game.units[ unitId ].getSelectableCells() ];
                    game.units[ unitId ].setTargetIntent( cells[ Math.floor( game.rng.next()*cells.length ) ] );
                }
                game.playNextRound();
                for ( let unitId in game.lastRound.intents ) {
                    if ( game.lastRound.intents[ unitId ].denyReason === Intent.DenyReason.UnforeseenConsequences ) throw new Error( "The rules leave some intents undecided" );
                }
            }
        }
    }
    static getFingerprint( rules ) { // Gets a short text that identifies some rules: if their code is different, then the text is different too //
        console.assert( rules, "Null argument found on function", rules );
        /* This is the algorithm FNV-1a, with 32 bits */
        let hash = 0x811C9DC5;
        for ( let character of rules.map( function( rule ) { return rule.name + ( rule.resolve || rule.getSteps ); } ).join( "\n" ) ) {
            hash = Math.imul( hash ^ character.codePointAt( 0 ), 0x01000193 );
        }
        return ( hash >>> 0 ).toString( 16 ).padStart( 8, "0" );
    }
}

class Sight { // Decides how far each unit can see. It is written in rules.js, together with the rules //
    // INSTANCE PROPERTIES //
    name;     // name of this sight
    getSteps; // function that receives a Unit and what it has just done, and gets the number of steps that the unit can see. The latter is an Intent, or null if the unit has just started or if it has just been captured

    // CONSTRUCTOR //
    constructor( name, getSteps ) {
        console.assert( name && typeof getSteps === "function", "Invalid argument found on constructor", name, getSteps );
        this.name = name;
        this.getSteps = function( unit, intent ) {
            let steps = getSteps( unit, intent );
            if ( !Number.isInteger( steps ) || steps < 0 ) throw new Error( "The sight \"" + name + "\" must be a number of steps, not " + steps );
            return steps;
        };
        this.getSteps.toString = function() { return getSteps.toString(); }; // see Rule.getFingerprint
    }
}

class Step { // A step represents a type of command that allows units to move around their current position //
    // INSTANCE PROPERTIES //
    nextCell; // the cell this unit will attempt to step into at the next round
    direction; // direction this step is pointing to

    // STATIC PROPERTIES //
    static Direction = Object.freeze({
        "North":     "north",      /* north direction, the default one. Used for HOLD intents */
        "NorthEast": "north-east", /* north-east direction */
        "East":      "east",       /* east direction */
        "SouthEast": "south-east", /* south-east direction */
        "South":     "south",      /* south direction. RESERVED: no step can point to it, because the cells have no neighbour there */
        "SouthWest": "south-west", /* south-west direction */
        "West":      "west",       /* west direction */
        "NorthWest": "north-west"  /* north-west direction */
    });
    static SextantToDirection = Object.freeze({
        /* The sextants are named after the points of the compass, while the directions are named after the look of the board */
        [ Compass.Sextant.North ]:     Step.Direction.NorthEast,
        [ Compass.Sextant.NorthEast ]: Step.Direction.East,
        [ Compass.Sextant.SouthEast ]: Step.Direction.SouthEast,
        [ Compass.Sextant.South ]:     Step.Direction.SouthWest,
        [ Compass.Sextant.SouthWest ]: Step.Direction.West,
        [ Compass.Sextant.NorthWest ]: Step.Direction.NorthWest
    });

    // CONSTRUCTOR //
    constructor( currentCell, nextCell ) {
        console.assert( currentCell && nextCell, "Null argument found on constructor", currentCell, nextCell );
        this.nextCell = nextCell;
        this.direction = ( currentCell === nextCell ) ? Step.Direction.North : Step.SextantToDirection[ currentCell.getSextantOf( nextCell ) ];
    }
}

class Intent { // An intent represents an objective that the player assigned to some unit //
    // INSTANCE PROPERTIES //
    id; // ID of the unit. Generated automatically when this intent is included in some round
    parentRound; // reference to the parent round of this intent
    unit; // the unit this intent is for
    currentCell; // the cell occupied by the unit before the round
    step; // the step fulfilling this intent on the next round
    action; // action intended by this intent
    outcome = Intent.Outcome.Pending; // final outcome of this intent
    denyReason; // the reason why this intent was denied

    // STATIC PROPERTIES //
    static Outcome = Object.freeze({
        "Granted": "Granted", /* this intent was granted */
        "Denied":  "Denied",  /* this intent was denied */
        "Pending": "Pending"  /* this intent is pending action */
    });
    static DenyReason = Object.freeze({
        "CircularLoop":           "CircularLoop",          /* this intent comes back in some loop of intents */
        "UnitConversion":         "UnitConversion",        /* this intent is denied due to its unit being converted */
        "MovementBlock":          "MovementBlock",         /* this intent of movement is blocked by some other unit */
        "MovementHole":           "MovementHole",          /* this intent of movement is blocked by a hole in the board */
        "ConversionBlock":        "ConversionBlock",       /* this intent of conversion is deflected by some other unit */
        "Turning":                "Turning",               /* the unit was not looking there, so it has spent the round to turn */
        "UnforeseenConsequences": "UnforeseenConsequences" /* this intent was denied due to unforeseen consequences */
    });
    static Action = Object.freeze({
        "Hold":    "Hold",    /* this intent is about holding position */
        "Move":    "Move",    /* this intent is about moving to another position */
        "Chase":   "Chase",   /* this intent is about chasing and capturing an enemy unit */
        "Escort":  "Escort",  /* this intent is about escorting and defending a friendly unit */
        "March":   "March"    /* this intent is about marching in a specified direction */
        /*"Harvest": "Harvest", /* this intent is about harvesting resources from the map */
        /*"Group":   "Group",   /* this intent is about regrouping in some position of the map */
        /*"Scout":   "Scout",   /* this intent is about scouting new regions of the map */
        /*"Align":   "Align",   /* this intent is about forming a trasversal line on the map */
        /*"Swarm":   "Swarm",   /* this intent is about forming a swarm circling around an area of the map */
        /*"Patrol":  "Patrol",  /* this intent is about patrolling an area of the map */
    });

    // CONSTRUCTOR //
    constructor( unit, targetCell, isMarching = false ) {
        console.assert( unit && targetCell, "Null argument found on constructor", unit, targetCell );
        this.unit = unit;
        this.currentCell = unit.currentCell;
        this.step = new Step( unit.currentCell, unit.getClosestSelectableCell( targetCell ) );

        // Find the action. A player does not know who is in a cell out of sight //
        let player = unit.currentPlayer;
        let targetUnit = player.canSee( targetCell ) ? targetCell.currentUnit : null;
        if ( targetUnit === unit ) {
            this.action = Intent.Action.Hold;
        } else if ( isMarching ) {
            this.action = Intent.Action.March;
        } else if ( !targetUnit ) {
            this.action = Intent.Action.Move;
        } else {
            this.action = ( targetUnit.currentPlayer === player ) ? Intent.Action.Escort : Intent.Action.Chase;
        }
    }

    // METHODS //
    deniedBy( denyReason ) { // Denies the current intent and explains the reason why //
        console.assert( denyReason, "Null argument found on method", this, denyReason );
        if ( this.outcome === Intent.Outcome.Pending ) {
            this.outcome = Intent.Outcome.Denied;
            this.denyReason = denyReason;
            this.unit.currentIntent = null;
        }
    }
    granted() { // Grants the current intent //
        console.assert( this.outcome === Intent.Outcome.Pending, "This intent has already been processed", this );
        let nextUnit = this.step.nextCell.currentUnit;
        if ( !nextUnit ) {
            this.unit.move();
        } else if ( nextUnit === this.unit ) {
            this.unit.hold();
        } else if ( nextUnit.currentPlayer === this.unit.currentPlayer ) {
            this.unit.defend( nextUnit );
        } else {
            nextUnit.convertTo( this.unit.currentPlayer, this );
        }
        this.outcome = Intent.Outcome.Granted;
        this.unit.currentIntent = null;
    }
}

class Gamer { // A gamer represents one participant of the game. Different gamers may behave differently or have different roles in respect to the game //
    // INSTANCE PROPERTIES //
    id;   // ID of this gamer. Automatically assigned
    name; // name chosen by this gamer
    type; // type of this gamer
    faction; // faction of this gamer, as seen by the first player. Assigned by Game.addNewPlayer. The server swaps it so that each client always sees itself as Faction.Self
    originX = 0;  // X coordinate of this gamer's origin, that is its starting cell (for local coordinate translation)
    originY = 0;  // Y coordinate of this gamer's origin, that is its starting cell (for local coordinate translation)
    rotation = 0; // number of sextant rotations (0–5) for this gamer's local coordinate frame
    isMirrored = false; // true if this gamer's local coordinate frame is mirrored
    units = {}; // map from unit ID to unit. It encloses all the units that belong to this gamer
    #maxSight = 0; // the longest sight among the units of this gamer
    #revealedCells = new Set(); // all the cells that the units of this gamer know without seeing them
    status = Gamer.Status.Playing; // current status of this gamer

    // STATIC PROPERTIES //
    static counter = 0; // simple counter
    static Type = Object.freeze({
        /* The computer players are controlled by the class Bot in bots.js, except for the passive ones */
        "Passive":    "Passive",    /* computer player with no reaction, positioned at regular intervals */
        "Fugitive":   "Fugitive",   /* computer player that flees away as soon an enemy becomes visible, then keeps getting far */
        "Solitary":   "Solitary",   /* computer player that runs out-of-sight as soon as an enemy becomes visible, but stays still otherwise */
        "Retiring":   "Retiring",   /* computer player that steps back as soon as an enemy gets closeby, but stays still otherwise */
        "Defensive":  "Defensive",  /* computer player that attacks as soon as an enemy gets closeby, but stays still otherwise */
        "Aggressive": "Aggressive", /* computer player that attacks as soon as an enemy becomes visible, but stays still otherwise */
        "Hunter":     "Hunter",     /* computer player that attacks as soon as an enemy becomes visible, then walks randomly until a new prey is found */
        "Marching":   "Marching",   /* computer player that marches in a random direction */
        "Drunkard":   "Drunkard",   /* computer player that walks randomly */
        "Trained":    "Trained",    /* computer player that does what a neural network has learnt */
        /* The remote players connect to the server */
        "Human":      "Human",      /* player controlled by a human */
        "External":   "External"    /* player controlled by some other program, such as a trained AI */
    });
    static Status = Object.freeze({
        "Playing":    "Playing",   /* this gamer is still playing */
        "Defeated":   "Defeated",  /* this gamer has been defeated */
        "Victorious": "Victorious" /* this gamer is victorious */
    });

    // CONSTRUCTOR //
    constructor( name, type = Gamer.Type.Human ) {
        this.id = "p" + (++Gamer.counter);
        this.name = name ? name : "Player Number " + this.id;
        this.type = type;
        this.faction = Faction.Neutral; // default; overwritten by Game.addNewPlayer if this gamer is competing
    }

    // FUNCTIONS //
    static isRemoteType( type ) { // Checks if the players of some type connect to the server, instead of being part of it //
        return type === Gamer.Type.Human || type === Gamer.Type.External;
    }

    // METHODS //
    getTotalUnits() { // Gets the total number of units currently owned by this gamer //
        return Object.keys( this.units ).length;
    }
    addUnit( unit ) { // Adds a unit to the gamer //
        console.assert( unit, "Null argument found on method", this, unit );
        this.units[ unit.id ] = unit;
        this.#maxSight = Math.max( this.#maxSight, unit.sight );
    }
    removeUnit( unit ) { // Removes a unit from the gamer //
        console.assert( unit, "Null argument found on method", this, unit );
        delete this.units[ unit.id ];
    }
    getVisibleCellsMap() { // Gets a map from the ID of a cell to the cell. It encloses all the cells that are currently visible by this gamer //
        let visibleCellsMap = {};
        for ( let unitId in this.units ) {
            this.units[ unitId ].getVisibleCells().forEach( function( cell ) {
                visibleCellsMap[ cell.id ] = cell;
            } );
        }
        return visibleCellsMap;
    }
    getVisibleHolesMap() { // Gets a map from the ID of a cell to the cell. It encloses all the holes that are currently visible by this gamer //
        let visibleHolesMap = {};
        for ( let unitId in this.units ) {
            this.units[ unitId ].getVisibleHoles().forEach( function( hole ) {
                visibleHolesMap[ hole.id ] = hole;
            } );
        }
        return visibleHolesMap;
    }
    canSee( cell ) { // Checks if the given cell is currently visible by this gamer //
        console.assert( cell, "Null argument found on method", this, cell );
        if ( cell.isHole ) return false;

        /* Two cells within the same number of steps can see each other, so it is faster to look for the units from the cell than the opposite */
        let thisGamer = this;
        return this.#revealedCells.has( cell ) || cell.getVisibleCells( this.#maxSight ).some( function( visibleCell ) {
            let unit = visibleCell.currentUnit;
            return unit && unit.currentPlayer === thisGamer && ( unit.sight === thisGamer.#maxSight || unit.getVisibleCells().includes( cell ) );
        } );
    }
    look( round ) { // Updates what the units of this gamer can see after a round, and marks all the cells and all the holes in sight //
        console.assert( round, "Null argument found on method", this, round );
        this.#maxSight = 0;
        this.#revealedCells.clear();
        for ( let unitId in this.units ) {
            let unit = this.units[ unitId ];
            unit.look( round );
            this.#maxSight = Math.max( this.#maxSight, unit.sight );
            for ( let cell of unit.revealedCells ) this.#revealedCells.add( cell );
            for ( let visibleCell of unit.getVisibleCells() ) visibleCell.visitingPlayers[ this.id ] = true;
            for ( let visibleHole of unit.getVisibleHoles() ) visibleHole.visitingPlayers[ this.id ] = true;
        }
    }
    setHoldIntents() { // Puts all the units of this gamer on hold //
        for ( let unitId in this.units ) {
            this.units[ unitId ].setHoldIntent();
        }
    }
}

class Game { // Represents one game: its map, its players, and all the units //
    // INSTANCE PROPERTIES //
    players = {}; // map from player ID to player
    map; // the playable map of this game
    resourcePattern; // the pattern used to fill the main passive player - aka, the resource - on the map
    carvings; // number of cells that the pattern "Kaleido" turns into holes, each one together with all its symmetric cells
    rules; // list of the Rule that resolve each round, and of the Sight of the units
    sight; // the Sight, which is one of the rules
    tuning; // see Round.tuning
    #currentRound; // current round of this game. Rounds are used as the unit of measure of time
    lastRound; // the last round that was completed, together with all its intents
    status = Game.Status.Active; // status of this game
    units = {}; // map from unit ID to unit, for all the units present in this game
    cheats = {}; // map from cheat code to boolean
    roundCounter = 0; // number of rounds elapsed
    freshEmojis = [ ...unitEmojis ]; // emoticons that are not used by any unit yet
    emojiUsageNumber = 1; // number of times the same emoticon can be used in this game

    // STATIC PROPERTIES //
    static DEBUG = false; // set to true to enable assertAllData() checks
    static KALEIDO_MAX_ATTEMPTS = 30; // number of times to try placing a Kaleido hole orbit before giving up (falls back to plain Snowflake)
    static Status = Object.freeze({
        "Active": "Active", /* this game is still active */
        "Over":   "Over"    /* this game is over */
    });
    static Cheat = Object.freeze({
        "NoFogOfWar":   "NoFogOfWar",   /* removes the fog of war from the map */
        "Invulnerable": "Invulnerable", /* enemy units cannot convert your units anymore */
        "ShowIntents":  "ShowIntents"   /* shows the enemy's intents */
    });
    static Pattern = Object.freeze({
        "Casual":    "Casual",    /* Resources placed completely randomly */
        "Uniform":   "Uniform",   /* Resources placed at regular intervals, evenly equidistributed */
        "Snowflake": "Snowflake", /* Resources placed randomly using the 12-fold symmetry of a snowflake */
        "Kaleido":   "Kaleido",   /* Snowflake layout PLUS one randomly-chosen hole reflected through the same 12-fold symmetry (the game's default) */
        "Empty":     "Empty"      /* No resources */
    });

    // CONSTRUCTOR //
    constructor( playerArray = [], map = new Map(), resourcePattern = Game.Pattern.Kaleido, seed = undefined, rules = gameRules /* see rules.js */, carvings = 1, tuning = {} ) {
        this.map = map;
        this.resourcePattern = resourcePattern;
        this.carvings = carvings;
        this.tuning = { ...Round.DEFAULT_TUNING, ...tuning };
        this.setRules( rules );
        this.rng = new SeededRandom( seed !== undefined ? seed : Date.now() );
        this.#currentRound = new Round( this.roundCounter, this.tuning );

        // Add the players to the game //
        let thisGame = this;
        playerArray.forEach( function(player, playerIndex) {
            Game.addNewPlayer( thisGame, player, playerIndex );
        } );

        // Add a neutral player, to be used as a "resource" //
        let resource = new Gamer( "Resource", Gamer.Type.Passive );
        Game.addNewPlayer( thisGame, resource );

        // Kaleido: before placing any resource, carve out some extra symmetric holes //
        // (each time, one randomly-chosen cell reflected through the same D6 orbit used by Snowflake) //
        if ( this.resourcePattern === Game.Pattern.Kaleido ) {
            for ( let index = 0; index < this.carvings; ++index ) {
                Game.applyKaleidoHoles( this );
            }
        }

        // Add the resources by using some specified pattern //
        let unitCount = 0, maxUnitCount, unit, cell, cells;
        switch( this.resourcePattern ) {
            case Game.Pattern.Casual:
                // Resources positioned randomly //
                for ( let index = Object.keys(this.units).length; index < this.map.defaultUnitCount; ++index ) {
                    unit = new Unit( this, resource, this.map.getRandomEmptyCell( this.rng ) );
                    resource.addUnit( unit );
                    this.units[ unit.id ] = unit;
                }
                break;
            case Game.Pattern.Uniform:
                // Resources equidistributed evenly //
                for ( let cellId in this.map.cells ) {
                    cell = this.map.cells[ cellId ];
                    if ( !cell.currentUnit && !cell.isHole && isHole(cell.x, cell.y, Map.DegreesOfFreedom.Five) ) {
                        unit = new Unit( this, resource, cell );
                        resource.addUnit( unit );
                        this.units[ unit.id ] = unit;
                    }
                }
                break;
            case Game.Pattern.Snowflake:
            case Game.Pattern.Kaleido:
                // Resources positioned to form a snowflake (Kaleido uses the same placement — its holes were applied above) //
                /* With many holes, there may be less room than usual. The cells beyond the hexagon at the center of the map are not part of the snowflake */
                maxUnitCount = Math.min( this.map.defaultUnitCount, Object.values( this.map.cells ).filter( function( cell ) {
                    return !cell.isHole && !cell.currentUnit && Math.max( Math.abs( cell.x ), Math.abs( cell.y ), Math.abs( cell.x + cell.y ) ) < map.length;
                } ).length );
                cell = this.map.getCell( 0, 0 );
                if ( !cell.isHole ) {
                    unit = new Unit( this, resource, cell );
                    resource.addUnit( unit );
                    this.units[ unit.id ] = unit;
                    ++unitCount;
                }
                while ( unitCount < maxUnitCount ) {
                    for ( let y = 0; y < this.map.length; ++y ) {
                        for ( let x = 0; x < this.map.length-y; ++x ) {
                            if ( unitCount < maxUnitCount && this.rng.next()*this.map.totalCells < this.map.defaultUnitCount ) {
                                cells = this.map.getSnowflakeSymmetryCells( x, y );
                                cells.forEach(function( cell, index ) {
                                    if ( !cell.currentUnit && !cell.isHole ) {
                                        unit = new Unit( thisGame, resource, cell );
                                        resource.addUnit( unit );
                                        thisGame.units[ unit.id ] = unit;
                                        ++unitCount;
                                    }
                                });
                            }
                        }
                    }
                }
                break;
            default: /* Game.Pattern.Empty */
                // DO NOTHING //
                break;
        }
    }

    // FUNCTIONS //
    static addNewPlayer( game, player, playerIndex ) { // Adds a player to a game, together with its first unit. Without an index, it is the neutral player //
        console.assert( game && player, "Null argument found on function", game, player );
        game.players[ player.id ] = player;

        // The competing players get their faction by order of seat //
        if ( Number.isInteger(playerIndex) && playerIndex >= 0 && playerIndex < orderedFactions.length ) {
            player.faction = orderedFactions[ playerIndex ];
        }

        // Place the first unit in the starting cell, which is also the origin of the local coordinates //
        if ( Number.isInteger(playerIndex) && playerIndex >= 0 && playerIndex < game.map.getStartingCells().length ) {
            let startingCell = game.map.getStartingCells()[ playerIndex ];
            player.originX = startingCell.x;
            player.originY = startingCell.y;
            let rotations = game.map.getStartingRotations();
            if ( playerIndex < rotations.length ) {
                player.rotation = rotations[ playerIndex ];
            }
            let unit = new Unit( game, player, startingCell );
            player.addUnit( unit );
            game.units[ unit.id ] = unit;
        }
    }
    static applyKaleidoHoles( game ) { // Turns one random cell and all its symmetric ones into holes //
        console.assert( game, "Null argument found on function", game );
        /* REMARK: some cells are not suitable, so many of them may be tried:
        (1) the center of the map is symmetric to itself only; (2) the cell must not be a hole already;
        (3) no starting cell can become a hole; (4) the holes must not split the map into separate parts.
        If no cell is suitable, then the map does not change */
        let map = game.map;

        // Collect candidate seeds: non-hole, non-origin, non-starting //
        let startingCellIds = {};
        map.getStartingCells().forEach( function( cell ) { startingCellIds[ cell.id ] = true; } );
        let originCellId = map.getCell( 0, 0 ).id;
        let candidates = [];
        for ( let cellId in map.cells ) {
            let cell = map.cells[ cellId ];
            if ( cell.isHole ) continue;
            if ( cell.id === originCellId ) continue;
            if ( startingCellIds[ cell.id ] ) continue;
            candidates.push( cell );
        }

        for ( let attempt = 0; attempt < Game.KALEIDO_MAX_ATTEMPTS && candidates.length > 0; ++attempt ) {
            // Pick a random candidate using the game's seeded RNG //
            let pickIdx = Math.floor( game.rng.next() * candidates.length );
            let seed = candidates[ pickIdx ];
            candidates.splice( pickIdx, 1 ); // don't retry the same seed

            // Compute the D6 orbit (de-duplicated) //
            let orbit = map.getSnowflakeSymmetryCells( seed.x, seed.y );

            // Reject if any orbit member is a starting cell — constraint (3) //
            let touchesStarting = false;
            for ( let i = 0; i < orbit.length; ++i ) {
                if ( startingCellIds[ orbit[i].id ] ) { touchesStarting = true; break; }
            }
            if ( touchesStarting ) continue;

            // Mark all non-hole orbit members as holes; remember what we changed so we can roll back //
            let marked = [];
            for ( let i = 0; i < orbit.length; ++i ) {
                let c = orbit[i];
                if ( !c.isHole ) { c.isHole = true; marked.push( c ); }
            }
            if ( marked.length === 0 ) continue; // whole orbit was already DoF holes — no-op

            // Connectivity check — constraint (4) //
            if ( map.areNonHoleCellsConnected() ) return true;

            // Failed: roll back and try again //
            for ( let i = 0; i < marked.length; ++i ) marked[ i ].isHole = false;
        }
        return false; // exhausted attempts without a valid placement — caller falls through to regular Snowflake placement
    }

    // METHODS //
    setRules( rules ) { // Changes the rules, between two rounds //
        console.assert( rules, "Null argument found on method", this, rules );
        this.rules = rules;
        this.sight = rules.find( function( rule ) { return rule instanceof Sight; } );
    }
    setPosition( position ) { // Replaces all the units and all the holes, before the first round. If the position is not possible, it throws an error //
        console.assert( position && this.roundCounter === 0, "Invalid argument found on method", this, position );
        /* The position has the same format as the first line of a recording. Without a list of holes, they stay where they are */
        let map = this.map;
        if ( position.players && position.players.length !== Object.keys( this.players ).length ) throw new Error( "The number of players is different" );
        function getCell( x, y ) {
            if ( !Number.isInteger( x ) || !Number.isInteger( y ) || !map.isValidCanonicalPosition( x, y ) ) throw new Error( "There is no cell " + x + "," + y );
            return map.getCell( x, y );
        }

        // Clear the map //
        for ( let unitId in this.units ) {
            let unit = this.units[ unitId ];
            unit.currentCell.removeCurrentUnit();
            unit.currentPlayer.removeUnit( unit );
        }
        this.units = {};

        // Place the holes, then the units //
        if ( position.holeCells ) {
            for ( let cellId in map.cells ) map.cells[ cellId ].isHole = false;
            position.holeCells.forEach( function( coords ) { getCell( coords[ 0 ], coords[ 1 ] ).isHole = true; } );
        }
        position.units.forEach( function( unitRecord ) {
            let cell = getCell( unitRecord.x, unitRecord.y );
            let player = this.players[ unitRecord.playerId ];
            if ( !player ) throw new Error( "There is no player " + unitRecord.playerId );
            if ( cell.isHole || cell.currentUnit ) throw new Error( "The cell " + cell.id + " is not free" );
            if ( unitRecord.direction && !orderedDirValues.includes( unitRecord.direction ) ) throw new Error( "There is no direction " + unitRecord.direction );
            let unit = new Unit( this, player, cell );
            unit.direction = unitRecord.direction || null;
            player.addUnit( unit );
            this.units[ unit.id ] = unit;
        }, this );
    }
    mirrorPlayers() { // Gives a mirrored view to half of the players (on average), so that nobody can take advantage of the difference between left and right //
        for ( let playerId in this.players ) {
            let player = this.players[ playerId ];
            if ( player.faction !== Faction.Neutral ) player.isMirrored = ( this.rng.next() < 0.5 );
        }
    }
    getTotalUnits() { // Gets the total number of units on this game //
        return Object.keys( this.units ).length;
    }
    getFreshRandomEmoji() { // Gets a random emoticon that is not used by any other unit //
        /* When a big map has more units than emoticons, all the emoticons are used again with a numeric suffix: "🚀", then "🚀2", then "🚀3" */
        if ( this.freshEmojis.length === 0 ) {
            let suffix = ++this.emojiUsageNumber;
            this.freshEmojis = unitEmojis.map( function( emoji ) { return emoji + suffix; } );
        }
        let randomIndex = Math.floor( this.rng.next()*this.freshEmojis.length );
        return this.freshEmojis.splice( randomIndex, 1 )[ 0 ];
    }
    addIntent( intent ) { // Adds an intent on this game //
        console.assert( intent, "Null argument found on method", this, intent );
        intent.parentRound = this.#currentRound;
        intent.id = intent.unit.id;
        this.#currentRound.intents[ intent.id ] = intent;
        intent.unit.currentIntent = intent;
    }
    playNextRound() { // Moves time forward by playing the next round of the game //
        // Start the game, if needed //
        if ( this.#currentRound.roundNumber === 0 ) {
            if ( Game.DEBUG ) console.log( "Game started" );
        } else {
            // Loop over all the units in the game //
            for ( let unitId in this.units ) {
                let unit = this.units[ unitId ];

                // Include a HOLD intent to all the units without intent //
                if ( !unit.currentIntent ) {
                    unit.setHoldIntent();
                }
            }
        }

        // Complete the current round //
        this.#currentRound.completeRound( this.rules );

        // Calculate the status of each player //
        for ( let playerId in this.players ) {
            let player = this.players[ playerId ];
            if ( player.getTotalUnits() === 0 ) {
                player.status = Gamer.Status.Defeated;
            } else {
                if ( player.getTotalUnits() === this.getTotalUnits() ) {
                    player.status = Gamer.Status.Victorious;
                    this.status = Game.Status.Over;
                }
            }
        }

        // Set the next round //
        ++this.roundCounter;
        this.lastRound = this.#currentRound;
        this.#currentRound = new Round( this.roundCounter, this.tuning );

        // All the units hold, unless they receive some command before the next round //
        for ( let playerId in this.players ) {
            this.players[ playerId ].look( this.lastRound );
            this.players[ playerId ].setHoldIntents();
        }

        // Assert clean state of the data (debug only) //
        if ( Game.DEBUG ) this.assertAllData();
    }
    assertAllData() { // Asserts that all the data in the game makes logical sense //
        // Check the cells //
        for ( let cellId in this.map.cells ) {
            let cell = this.map.cells[ cellId ];
            console.assert( cell.parentMap && Number.isInteger(cell.x) && Number.isInteger(cell.y), "Null argument found on cell", cell );
        }

        // Check the units //
        for ( let unitId in this.units ) {
            let unit = this.units[ unitId ];
            console.assert( unit.parentGame && unit.currentPlayer && unit.currentCell, "Null argument found on unit", unit );

            // Check that the current cell has a reference to the unit //
            console.assert( unit.currentCell.currentUnit && unit.currentCell.currentUnit === unit, "Cell does not have reference to its occupying unit", unit );
        }

        // Check the intents //
        let round = this.lastRound;
        for( let intentId in round.intents ) {
            let intent = round.intents[ intentId ];
            console.assert( intent.unit && intent.step.nextCell, "Null argument found on intent", intent );
            console.assert( intent.outcome !== Intent.Outcome.Pending, "This intent has not been processed", intent );
        }

        // Check that each unit has its own cell //
        let cellIdToUnit = {};
        for ( let unitId in this.units ) {
            let unit = this.units[ unitId ];
            let otherUnit = cellIdToUnit[ unit.currentCell.id ];
            if ( otherUnit ) {
                console.assert( false, "Found two units on the same cell", unit, otherUnit );
            } else {
                cellIdToUnit[ unit.currentCell.id ] = unit;
            }
        }

        // Check that each cell has its own unit //
        let unitIdToCell = {};
        for ( let cellId in this.map.cells ) {
            let cell = this.map.cells[ cellId ];
            if ( !cell.isHole && cell.currentUnit ) {
                let otherCell = unitIdToCell[ cell.currentUnit.id ];
                if ( otherCell ) {
                    console.assert( false, "Found two cells with the same unit", cell, otherCell );
                } else {
                    unitIdToCell[ cell.currentUnit.id ] = cell;
                }
            }
        }
    }
}
