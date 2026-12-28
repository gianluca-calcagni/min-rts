"use strict";

// Server (domain.js): Game     Map     Cell     Unit     Round     Intent     Gamer
// Client:             Play     Board   Position Piece    Order     Command    Pathfinder
// Shared (utils.js):  Compass  Faction GameEvent         SeededRandom

// The map must be isotropic ( = no special directions ) and homogeneous ( = no special places ) so to make the game as fair as possible

// CLASSES //

class Cell { // Represents an internal cell of some map. Only cells can be occupied or visited by units
    // INSTANCE PROPERTIES //
    parentMap; // reference to the parent map
    id;  // ID of this cell, depending on its coordinates
    x;   // absolute coordinate X of this cell in the parent map
    y;   // absolute coordinate Y of this cell in the parent map
    isHole; // true if (and only if) this cell is a hole in the map. Holes cannot be occupied by units
    currentUnit; // a reference to some unit that is occupying this cell
    visitingPlayers = {}; // map from player ID to true; contains the players that had visibility over this cell (or this hole) in the past
    #adjacentCells; // list of all the adjacent cells, starting from the North direction in clockwise order
    #visibleCells; // list of all the cells that can be seen from this cell
    #visibleHoles; // list of all the holes that can be seen from this cell

    // CONSTRUCTOR //
    constructor( map, id, x, y ) {
        console.assert( map && id && Number.isInteger(x) && Number.isInteger(y), "Null argument found on constructor", map, id, x, y );
        this.parentMap = map;
        this.id = id;
        this.x = x;
        this.y = y;
        this.isHole = Map.isHole( x, y, map.degreesOfFreedom );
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
    getVisibleCells() { // Gets an array containing all the cells that can be seen from this cell: they are up to two steps away, and holes block the view //
        if ( !this.#visibleCells ) this.#lookAround();
        return this.#visibleCells;
    }
    getVisibleHoles() { // Gets an array containing all the holes that can be seen from this cell: they are up to two steps away, but not behind another hole //
        if ( !this.#visibleHoles ) this.#lookAround();
        return this.#visibleHoles;
    }
    #lookAround() { // Finds all the cells and all the holes that can be seen from this cell //
        /* This is calculated once only, so the holes of the map must not change after the start of the game */
        let visibleCells = new Set();
        let visibleHoles = new Set();
        this.getAdjacentCells().forEach( function( adjacentCell ) {
            if ( adjacentCell.isHole ) {
                visibleHoles.add( adjacentCell );
            } else {
                visibleCells.add( adjacentCell );
                adjacentCell.getAdjacentCells().forEach( function( otherAdjacentCell ) {
                    ( otherAdjacentCell.isHole ? visibleHoles : visibleCells ).add( otherAdjacentCell );
                } );
            }
        } );
        this.#visibleCells = [ ...visibleCells ];
        this.#visibleHoles = [ ...visibleHoles ];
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

class Map { // A map is composed by cells in a tabular grid, forming rows and columns. The cells are tiling the map. Some cells are "canonical", while the rest are repetitions of the cells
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

    // FUNCTIONS //
    static mathMod( x, y, z ) { // Calculates "result = x mod(y) + z" where z <= result < z+y //
        return mathMod( x, y, z );
    }
    static isHole( x, y, degreesOfFreedom ) { // Returns true if (and only if) the absolute coordinates lie on a hole //
        return isHole( x, y, degreesOfFreedom );
    }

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

class Unit { // Represents a unit in the map. Units belong to players and can move around in the map
    /* REMARK: a unit does not remember its past. What happened during the last round is in Game.lastRound */

    // INSTANCE VARIABLES //
    id; // ID of this unit: it is an emoticon, also used as its label. Automatically assigned
    parentGame; // reference to the parent game
    currentPlayer; // the player that is currently owning this unit
    currentCell; // the cell currently occupied by this unit
    currentIntent; // the current intent of this unit, or null if it has been processed already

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
    }

    // METHODS //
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
    intents = {}; // map from unit ID to intent. It encloses all the intents that belong to this round
    conversions = {}; // map from unit ID to the intent of its attacker. It encloses all the units converted during this round

    // CONSTRUCTOR //
    constructor( roundNumber ) {
        console.assert( Number.isInteger(roundNumber), "Null argument found on constructor", roundNumber );
        this.roundNumber = roundNumber;
    }

    // METHODS //
    denyCircularIntents() { // Finds all the intents forming a loop, and then it denies them //
        // Create some maps from unit ID to intent, from unit ID to its chased/escorted unit ID, and from unit ID to the array of all the following unit IDs //
        let unitIdToIntent = {};
        let unitIdToNextUnitId = {};

        // Loop over each intent to populate the maps unitIdToIntent and unitIdToNextUnitId //
        for ( let intentId in this.intents ) {
            let intent = this.intents[ intentId ];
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
    }
    satisfyMoveIntents() { // Finds all the valid intents about moving to an empty cell, and then it satisfies them //
        // Set a flag that is used in a while loop to decide if more unit movements are needed //
        let thereAreStillUnitsWithPendingIntent = true;
        while ( thereAreStillUnitsWithPendingIntent ) {
            // Create a map of all the contested cells and aggregate by their intents //
            let contestedCellIdToContestors = {};
            for ( let intentId in this.intents ) {
                let intent = this.intents[ intentId ];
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

            // Temptatively set the flag to false //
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
    }
    satisfyAttackIntents() { // Finds all the valid intents about capturing an enemy unit, and then it satisfies them //
        // Set a flag that is used in a while loop to decide if more unit conversions are needed //
        let thereAreStillUnitsWithPendingIntent = true;
        while ( thereAreStillUnitsWithPendingIntent ) {
            // Create a map of all the contested units and aggregate by their players and by their intents //
            let contestedUnitIdToContestingPlayers = {};
            for ( let intentId in this.intents ) {
                let intent = this.intents[ intentId ];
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

            // Temptatively set the flag to false //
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
    }
    satisfyHoldIntents() { // Finds all the valid intents about holding its current cell, and then it satisfies them //
        // Loop over the remaining intents //
        for ( let intentId in this.intents ) {
            let intent = this.intents[ intentId ];
            // Check if the intent is still pending and it is about holding a position //
            if ( intent.outcome === Intent.Outcome.Pending && intent.step.nextCell.id === intent.unit.currentCell.id ) {
                // In such a case, satisfy the intent since this unit was not converted to any other player //
                intent.granted();
            }
        }
    }
    completeRound() { // Completes this round by handling all the intents within //
        /* REMARK: an intent is satisfied only when its outcome is deterministically non-ambiguous and non-conflicting with any other intent.
        In practice, that means that an intent is satisfied if (and only if) it will be granted in all the permutations of the order of execution of the intents.
        The algorithm repeats itself in loop until no intent can be satisfied anymore. The rest of the intents is denied */

        // Do not satisfy any circular loop of intents //
        this.denyCircularIntents();

        // Satisfy the intents of moving //
        this.satisfyMoveIntents();

        // Satisfy the intents of attacking or defending //
        this.satisfyAttackIntents();

        // Satisfy the intents of holding //
        this.satisfyHoldIntents();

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

class Rule { // A rule represents one criteria and one action on a given intent. If the criteria is met, its action is executed. If an action is executed, the state of the game is changed //
    /* REMARK: this class is not used yet, because the rules are still part of Round.completeRound(). It is meant for experimenting with different sets of rules.
    Each round must evaluate all the rules on all its intents, based on a strategy called "of minimal conflict" */

    // STATIC PROPERTIES //
    static Evaluation = Object.freeze({
        "StepOnHole":  Rule.evaluateStepOnHole,  /* A unit is stepping into a hole */
        "StepOnEmpty": Rule.evaluateStepOnEmpty, /* A unit is stepping into an empty cell */
        "StepOnUnit":  Rule.evaluateStepOnUnit   /* A unit is stepping into another unit */
    });
    /* REMARK: the following order is so that: (1) units cannot move to holes; (2) units will be able to move around and flee from attacks; (3) units can attack other units */
    static EvaluationOrder = [
        Rule.Evaluation.StepOnHole,
        Rule.Evaluation.StepOnEmpty,
        Rule.Evaluation.StepOnUnit
    ];

    // FUNCTIONS //
    static evaluateStepOnHole( intent ) { // The unit does not move, if its next cell is a hole //
        console.assert( intent, "Null argument found on function", intent );
        // CRITERIA //
        if ( intent.step.nextCell.isHole ) {
            // ACTION //
            // DO NOTHING //
            return true;
        } else {
            return false;
        }
    }
    static evaluateStepOnEmpty( intent ) { // The unit moves, if its next cell is empty //
        console.assert( intent, "Null argument found on function", intent );
        // CRITERIA //
        if ( !intent.step.nextCell.currentUnit ) {
            // ACTION //
            // MOVE //
            intent.unit.move( intent.step.nextCell );
            return true;
        } else {
            return false;
        }
    }
    static evaluateStepOnUnit( intent ) { // The unit converts another one, if its next cell is occupied //
        console.assert( intent, "Null argument found on function", intent );
        // CRITERIA //
        if ( intent.step.nextCell.currentUnit ) {
            // ACTION //
            // CONVERT //
            intent.step.nextCell.currentUnit.convertTo( intent.unit.currentPlayer, intent );
            return true;
        } else {
            return false;
        }
    }
}

class Step { // A step represents a type of command that allows units to move around their current position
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

class Intent { // An intent represents an objective that the player assigned to some unit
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

class Gamer { // A gamer represents one participant of the game. Different gamers may behave differently or have different roles in respect to the game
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
    }
    removeUnit( unit ) { // Removes a unit from the gamer //
        console.assert( unit, "Null argument found on method", this, unit );
        delete this.units[ unit.id ];
    }
    getVisibleCellsMap() { // Gets a map from the ID of a cell to the cell. It encloses all the cells that are currently visible by this gamer //
        let visibleCellsMap = {};
        for ( let unitId in this.units ) {
            this.units[ unitId ].currentCell.getVisibleCells().forEach( function( cell ) {
                visibleCellsMap[ cell.id ] = cell;
            } );
        }
        return visibleCellsMap;
    }
    getVisibleHolesMap() { // Gets a map from the ID of a cell to the cell. It encloses all the holes that are currently visible by this gamer //
        let visibleHolesMap = {};
        for ( let unitId in this.units ) {
            this.units[ unitId ].currentCell.getVisibleHoles().forEach( function( hole ) {
                visibleHolesMap[ hole.id ] = hole;
            } );
        }
        return visibleHolesMap;
    }
    canSee( cell ) { // Checks if the given cell is currently visible by this gamer //
        console.assert( cell, "Null argument found on method", this, cell );
        /* Visibility is mutual: if a unit can see this cell, then the unit can also be seen from this cell */
        let thisGamer = this;
        return !cell.isHole && cell.getVisibleCells().some( function( visibleCell ) {
            return visibleCell.currentUnit && visibleCell.currentUnit.currentPlayer === thisGamer;
        } );
    }
    explore() { // Marks all the cells and all the holes that are currently visible by this gamer //
        let exploredCells = { ...this.getVisibleCellsMap(), ...this.getVisibleHolesMap() };
        for ( let cellId in exploredCells ) {
            exploredCells[ cellId ].visitingPlayers[ this.id ] = true;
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
    id; // ID of this game. Automatically assigned
    players = {}; // map from player ID to player
    map; // the playable map of this game
    resourcePattern; // the pattern used to fill the main passive player - aka, the resource - on the map
    #currentRound; // current round of this game. Rounds are used as the unit of measure of time
    lastRound; // the last round that was completed, together with all its intents
    status = Game.Status.Active; // status of this game
    units = {}; // map from unit ID to unit, for all the units present in this game
    cheats = {}; // map from cheat code to boolean
    roundCounter = 0; // number of rounds elapsed
    freshEmojis = [ ...unitEmojis ]; // emoticons that are not used by any unit yet
    emojiUsageNumber = 1; // number of times the same emoticon can be used in this game

    // STATIC PROPERTIES //
    static #counter = 0; // simple counter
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
    constructor( playerArray = [], map = new Map(), resourcePattern = Game.Pattern.Kaleido, seed = undefined ) {
        this.id = "g" + (++Game.#counter);
        this.map = map;
        this.resourcePattern = resourcePattern;
        this.rng = new SeededRandom( seed !== undefined ? seed : Date.now() );
        this.#currentRound = new Round( this.roundCounter );

        // Add the players to the game //
        let thisGame = this;
        playerArray.forEach( function(player, playerIndex) {
            Game.addNewPlayer( thisGame, player, playerIndex );
        } );

        // Add a neutral player, to be used as a "resource" //
        let resource = new Gamer( "Resource", Gamer.Type.Passive );
        Game.addNewPlayer( thisGame, resource );

        // Kaleido: before placing any resource, carve out an extra symmetric hole pattern //
        // (one randomly-chosen cell reflected through the same D6 orbit used by Snowflake) //
        if ( this.resourcePattern === Game.Pattern.Kaleido ) {
            Game.applyKaleidoHoles( this );
        }

        // Add the resources by using some specified pattern //
        let unitCount = 0, unit, cell, cells;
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
                    if ( !cell.currentUnit && !cell.isHole && Map.isHole(cell.x, cell.y, Map.DegreesOfFreedom.Five) ) {
                        unit = new Unit( this, resource, cell );
                        resource.addUnit( unit );
                        this.units[ unit.id ] = unit;
                    }
                }
                break;
            case Game.Pattern.Snowflake:
            case Game.Pattern.Kaleido:
                // Resources positioned to form a snowflake (Kaleido uses the same placement — its holes were applied above) //
                cell = this.map.getCell( 0, 0 );
                if ( !cell.isHole ) {
                    unit = new Unit( this, resource, cell );
                    resource.addUnit( unit );
                    this.units[ unit.id ] = unit;
                    ++unitCount;
                }
                while ( unitCount < this.map.defaultUnitCount ) {
                    for ( let y = 0; y < this.map.length; ++y ) {
                        for ( let x = 0; x < this.map.length-y; ++x ) {
                            if ( unitCount < this.map.defaultUnitCount && this.rng.next()*this.map.totalCells < this.map.defaultUnitCount ) {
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
        this.#currentRound.completeRound();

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
        this.#currentRound = new Round( this.roundCounter );

        // All the units hold, unless they receive some command before the next round //
        for ( let playerId in this.players ) {
            this.players[ playerId ].setHoldIntents();
            this.players[ playerId ].explore();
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
