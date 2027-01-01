"use strict";

// Utilities shared by the client, by the server, and by the replay viewer.
// This file must be loaded before all the others.

class Compass { // The direction from the center of the map to some given point //
    // STATIC PROPERTIES //
    static Sextant = Object.freeze({ // Represents a sixth of the map //
        "North":     "North",     /* northern sextant */
        "NorthEast": "NorthEast", /* north-eastern sextant */
        "SouthEast": "SouthEast", /* south-eastern sextant */
        "South":     "South",     /* southern sextant */
        "SouthWest": "SouthWest", /* south-western sextant */
        "NorthWest": "NorthWest"  /* north-western sextant */
    });
    static orderedSextants = [ /* The default order is clockwise, so to minimize the number of turns when selecting the minimal path to some target cell */
        Compass.Sextant.North,
        Compass.Sextant.NorthEast,
        Compass.Sextant.SouthEast,
        Compass.Sextant.South,
        Compass.Sextant.SouthWest,
        Compass.Sextant.NorthWest
    ];

    // FUNCTIONS //
    static getSextant( x, y ) { // Gets the sextant in which the given coordinates are resting, in respect to the center of the map //
        console.assert( Number.isInteger(x) && Number.isInteger(y), "Null argument found on function", x, y );
        if ( x <= 0 && y > 0 && x+y > 0 ) { // NORTH SEXTANT
            return Compass.Sextant.North;
        } else if ( x > 0 && y >= 0 ) { // NORTH-EAST SEXTANT
            return Compass.Sextant.NorthEast;
        } else if ( x > 0 && y < 0 && x+y >= 0 ) { // SOUTH-EAST SEXTANT
            return Compass.Sextant.SouthEast;
        } else if ( x >= 0 && y < 0 && x+y < 0 ) { // SOUTH SEXTANT
            return Compass.Sextant.South;
        } else if ( x < 0 && y <= 0 ) { // SOUTH-WEST SEXTANT
            return Compass.Sextant.SouthWest;
        } else if ( x < 0 && y > 0 && x+y <= 0 ) { // NORTH-WEST SEXTANT
            return Compass.Sextant.NorthWest;
        } else {
            return null; /* This happens only at the center of the map */
        }
    }
    static getTurnsNumber( fromSextant, toSextant ) { // Gets the number of turns required to get from the first sextant to the second sextant, while following the default turn order //
        console.assert( fromSextant && toSextant, "Null arguments found on function", fromSextant, toSextant );
        let fromIndex = Compass.orderedSextants.indexOf( fromSextant );
        let   toIndex = Compass.orderedSextants.indexOf(   toSextant );
        let turnsNumber = toIndex - fromIndex;
        return turnsNumber >= 0 ? turnsNumber : turnsNumber + 6;
    }
    static exploreDepth( x, y, max, maxSum ) { // This is used to explore the depth of a triangular disposition of cells; specifically, the triangular disposition of the top-right triangle on the North-East sextant //
        console.assert( Number.isInteger(x) && Number.isInteger(y) && Number.isInteger(max) && Number.isInteger(maxSum), "Invalid argument found on function", x, y, max, maxSum );
        if ( x === max || y === max || x+y === maxSum ) {
            return 1;
        } else {
            return 1 + Compass.exploreDepth( x, y, max-1, maxSum+1 );
        }
    }
    static rotateByMultipleSextants( x, y, turnsNumber ) { // Rotates the coordinates by multiple sextants in clockwise order //
        console.assert( Number.isInteger(x) && Number.isInteger(y) && Number.isInteger(turnsNumber), "Null arguments found on function", x, y );
        switch( turnsNumber % 6 ) {
            case  5:
            case -1:
                return [ -y, x+y ];
            case  4:
            case -2:
                return [ -x-y, x ];
            case  3:
            case -3:
                return [ -x, -y ];
            case  2:
            case -4:
                return [ y, -x-y ];
            case  1:
            case -5:
                return [ x+y, -x];
            default: /* case 0: */
                return [ x, y ];
        }
    }
}

// SHARED MAP UTILITIES //

const MapShape = Object.freeze({
    "Hexagon": "Hexagon", /* this map is shaped as an hexagon */
    "Rhombus": "Rhombus", /* this map is shaped as a rhombus */
    "Square":  "Square",  /* this map is shaped as a square */
    /* The opposite edges of an hexagon are joined with a shift of one cell, always in the same sense of rotation. Hence its mirror image
    is a different map, where the shift is in the opposite sense. This shape is only for the players with a mirrored view */
    "MirroredHexagon": "MirroredHexagon"
});

const MapDegreesOfFreedom = Object.freeze({
    "Three": "triangular", /* this map can be tiled by regular triangles. Note that 6 regular triangles form an hexagon */
    "Four":  "tetragonal", /* this map can be tiled by rhombilles. Note that 3 rhombilles form an hexagon */
    "Five":  "pentagonal", /* this map can be tiled by pentagons. This is a tiling of type 5, group p6, orbifold signature 632, with a 6-tile primitive unit. Note that 6 pentagons form 7 regular hexagons in a "flower" shape */
    "Six":   "hexagonal"   /* this map can be tiled by regular hexagons */
});

function mathMod( x, y, z ) { // Calculates "result = x mod(y) + z" where z <= result < z+y //
    console.assert( Number.isInteger(x) && Number.isInteger(y), "Invalid argument found on function", x, y );
    if ( z === undefined ) z = 0;
    let remainder = (x-z) % y;
    return ( remainder < 0 ) ? remainder + y + z : remainder + z;
}

function isHole( x, y, degreesOfFreedom ) { // Returns true if (and only if) the coordinates lie on a hole //
    console.assert( Number.isInteger(x) && Number.isInteger(y) && degreesOfFreedom, "Null argument found on function", x, y, degreesOfFreedom );
    switch( degreesOfFreedom ) {
        case MapDegreesOfFreedom.Three: // Acceptable length for rhombus: 2*length-1 mod(3)=0, aka length mod(3)=2; for hexagon: never
            return (mathMod(x,3)===0 && mathMod(y,3)===0) || (mathMod(x,3)===1 && mathMod(y,3)===1) || (mathMod(x,3)===2 && mathMod(y,3)===2);
        case MapDegreesOfFreedom.Four: // Acceptable length for rhombus: 2*length-1 mod(2)=0, aka never; for hexagon: never
            return (mathMod(x,2)===0 && mathMod(y,2)===0);
        case MapDegreesOfFreedom.Five: // Acceptable length for rhombus: 2*length-1 mod(7)=0, aka length mod(7)=4; for hexagon: length mod(7)=2
            return (mathMod(x,7)===0 && mathMod(y,7)===0) || (mathMod(x,7)===1 && mathMod(y,7)===4) || (mathMod(x,7)===2 && mathMod(y,7)===1) ||
            (mathMod(x,7)===3 && mathMod(y,7)===5) || (mathMod(x,7)===4 && mathMod(y,7)===2) || (mathMod(x,7)===5 && mathMod(y,7)===6) || (mathMod(x,7)===6 && mathMod(y,7)===3);
        default:
            return false;
    }
}

function isValidCanonicalPosition( x, y, length, shape ) { // Returns true if the coordinates are valid for the given map shape //
    console.assert( Number.isInteger(x) && Number.isInteger(y) && Number.isInteger(length) && shape, "Null argument found on function", x, y, length, shape );
    switch( shape ) {
        case MapShape.Hexagon:
        case MapShape.MirroredHexagon:
            return x > -length && x < length && y > -length && y < length && x + y > -length && x + y < length;
        default: /*Rhombus*/
            return x > -length && x < length && y > -length && y < length;
    }
}

function getCanonicalCoords( x, y, length, shape ) { // Gets canonical coordinates for the given map shape //
    console.assert( Number.isInteger(x) && Number.isInteger(y) && Number.isInteger(length) && shape, "Null argument found on function", x, y, length, shape );
    let diameter = 2 * length - 1;

    // Apply different logic depending on the shape of the map //
    switch( shape ) {
        case MapShape.Hexagon:
            // If the cell is not canonically internal to the hexagon, we need to translate it on the other side of the hexagon //
            if ( !isValidCanonicalPosition( x, y, length, shape ) ) {
                // Translate the coordinates based on the current sextant //
                switch( Compass.getSextant(x,y) ) {
                    case Compass.Sextant.North:
                        x = x + length - 1; y = y - diameter; break;
                    case Compass.Sextant.NorthEast:
                        x = x - length; y = y - length + 1; break;
                    case Compass.Sextant.SouthEast:
                        x = x - diameter; y = y + length; break;
                    case Compass.Sextant.South:
                        x = x - length + 1; y = y + diameter; break;
                    case Compass.Sextant.SouthWest:
                        x = x + length; y = y + length - 1; break;
                    case Compass.Sextant.NorthWest:
                        x = x + diameter; y = y - length; break;
                    default:
                        // In this case, the coordinates must be the center of the map //
                        console.assert( x === 0 && y === 0, "Wrong coordinates", x, y );
                        break;
                }
                return getCanonicalCoords( x, y, length, shape );
            }
            break;
        case MapShape.MirroredHexagon:
            let mirrored = mirrorCoords( x, y );
            let canonical = getCanonicalCoords( mirrored[0], mirrored[1], length, MapShape.Hexagon );
            return mirrorCoords( canonical[0], canonical[1] );
        default: /*Rhombus*/
            // Calculate the MOD of the coordinates //
            x = mathMod( x, diameter, -(length - 1) );
            y = mathMod( y, diameter, -(length - 1) );
            break;
    }

    // Return the resulting coordinates //
    return [ x, y ];
}

function getDistance( fromX, fromY, toX, toY, length, shape ) { // Calculates the distance between two cells, across the edges of the map too //
    console.assert( Number.isInteger(fromX) && Number.isInteger(fromY) && Number.isInteger(toX) && Number.isInteger(toY) && Number.isInteger(length) && shape, "Null argument found on function", fromX, fromY, toX, toY, length, shape );
    let cellCoords = getCanonicalCoords( toX - fromX, toY - fromY, length, shape );
    let deltaX = cellCoords[ 0 ];
    let deltaY = cellCoords[ 1 ];
    switch( shape ) {
        case MapShape.Hexagon:
        case MapShape.MirroredHexagon:
            /*switch( Compass.getSextant(deltaX,deltaY) ) {
                case Compass.Sextant.North:
                    return deltaY;
                case Compass.Sextant.NorthEast:
                    return deltaX + deltaY;
                case Compass.Sextant.SouthEast:
                    return deltaX;
                case Compass.Sextant.South:
                    return -deltaY;
                case Compass.Sextant.SouthWest:
                    return -(deltaX + deltaY);
                case Compass.Sextant.NorthWest:
                    return -deltaX;
                default:
                    return 0;
            }*/
            /* All the logic above can be comfortably written as below */
            return Math.max( Math.abs(deltaX), Math.abs(deltaY), Math.abs(deltaX+deltaY) );
        default: /*MapShape.Rhombus*/
            if ( Math.abs(deltaX+deltaY) >= length ) {
                /* In this case, that cell is in the North-East or in the South-West sextant; we need to apply a special logic by exploring the depth of the top-right triangle of cells */
                return length - 1 + Compass.exploreDepth( Math.abs(deltaX), Math.abs(deltaY), length - 1, length );
            } else {
                /* In this case, just calculate the distance as if we were on an hexagon */
                return Math.max( Math.abs(deltaX), Math.abs(deltaY), Math.abs(deltaX+deltaY) );
            }
    }
    /*return Math.ceil( Math.sqrt(deltaX*deltaX + deltaY*deltaY + deltaX*deltaY) );*/ // This number grows too quick for big deltas
}

const DEFAULT_SIGHT = 2; // number of steps that a unit can see, whenever a recording does not mention it. The rules can choose any other number
const orderedDirValues = [ "north-east", "east", "south-east", "south-west", "west", "north-west" ]; // values of Step.Direction and of StepDirection in clockwise order. North and South are excluded, because no unit can go there

function lookAround( x, y, steps, directions, isHoleCell, length, shape ) { // Finds what a unit can see from a cell, as { cells, holes }: two lists of coordinates. The first ones are the cell itself, then the closest ones //
    console.assert( Number.isInteger(x) && Number.isInteger(y) && Number.isInteger(steps) && isHoleCell && Number.isInteger(length) && shape, "Invalid argument found on function", x, y, steps, directions, isHoleCell, length, shape );
    /* This is a breadth-first search. Holes block the view, but those next to the unit are always known. The argument isHoleCell is a function that receives the ID of a cell.
    The directions are a list, or null if the unit looks all around itself. With a list, the view starts from those directions only, and then it always goes farther: it never comes back to the sides of the unit */
    let cells = [ [ x, y ] ], holes = [];
    let knownIds = new Set( [ [ x, y ].toString() ] );
    let lastCells = cells;
    for ( let step = 1; step <= Math.max( steps, 1 ); ++step ) {
        let nextCells = [];
        for ( let lastCell of lastCells ) {
            orderedDirValues.forEach( function( direction, index ) {
                let increment = Compass.rotateByMultipleSextants( 0, 1, index );
                let coords = getCanonicalCoords( lastCell[ 0 ] + increment[ 0 ], lastCell[ 1 ] + increment[ 1 ], length, shape );
                let cellId = coords.toString();
                if ( knownIds.has( cellId ) ) return;
                let isBlocked = isHoleCell( cellId );
                if ( !isBlocked && step > steps ) return;
                if ( !isBlocked && directions && ( step === 1 ? !directions.includes( direction ) : getDistance( x, y, coords[ 0 ], coords[ 1 ], length, shape ) < step ) ) return;
                knownIds.add( cellId );
                ( isBlocked ? holes : nextCells ).push( coords );
            } );
        }
        cells = cells.concat( nextCells );
        lastCells = nextCells;
    }
    return { cells: cells, holes: holes };
}

// COORDINATE TRANSLATION (each player has its own local coordinates) //
/* A frame is anything with the properties { originX, originY, rotation, isMirrored }, such as a player in the engine or in a recording */

function mirrorCoords( x, y ) { // Mirrors the coordinates by swapping North and South. If this is applied twice, nothing changes //
    console.assert( Number.isInteger(x) && Number.isInteger(y), "Invalid argument found on function", x, y );
    return [ x + y, -y ];
}

function mirrorDirection( direction ) { // Mirrors a direction by swapping North and South //
    console.assert( direction, "Null argument found on function", direction );
    let idx = orderedDirValues.indexOf( direction );
    if ( idx === -1 ) return direction; // "north" (hold) or unknown — leave unchanged
    return orderedDirValues[ mathMod( 2 - idx, 6 ) ];
}

function getLocalShape( shape, frame ) { // Gets the shape of the map as seen by a player //
    console.assert( shape && frame, "Null argument found on function", shape, frame );
    return ( frame.isMirrored && shape === MapShape.Hexagon ) ? MapShape.MirroredHexagon : shape;
}

function globalToLocal( x, y, frame, length, shape ) { // Translates some coordinates into those seen by a player //
    console.assert( Number.isInteger(x) && Number.isInteger(y) && Number.isInteger(length) && frame && shape, "Null argument found on function", x, y, length, frame, shape );
    // Translate the origin //
    let dx = x - frame.originX;
    let dy = y - frame.originY;
    let wrapped = getCanonicalCoords( dx, dy, length, shape );

    // Rotate in the opposite order of the player //
    let rotated = Compass.rotateByMultipleSextants( wrapped[0], wrapped[1], -frame.rotation );
    if ( !frame.isMirrored ) return rotated;

    // Mirror. The rhombus is not symmetric, so the canonical coordinates must be calculated again //
    let mirrored = mirrorCoords( rotated[0], rotated[1] );
    return getCanonicalCoords( mirrored[0], mirrored[1], length, getLocalShape( shape, frame ) );
}

function localToGlobal( x, y, frame, length, shape ) { // Translates some coordinates seen by a player into the global ones //
    console.assert( Number.isInteger(x) && Number.isInteger(y) && Number.isInteger(length) && frame && shape, "Null argument found on function", x, y, length, frame, shape );
    // Mirror //
    let mirrored = frame.isMirrored ? mirrorCoords( x, y ) : [ x, y ];

    // Rotate //
    let rotated = Compass.rotateByMultipleSextants( mirrored[0], mirrored[1], frame.rotation );

    // Translate the origin //
    let gx = rotated[0] + frame.originX;
    let gy = rotated[1] + frame.originY;
    return getCanonicalCoords( gx, gy, length, shape );
}

function globalToLocalDirection( direction, frame ) { // Translates a direction into the one seen by a player //
    console.assert( direction && frame, "Null argument found on function", direction, frame );
    let rotated = rotateDirection( direction, -frame.rotation );
    return frame.isMirrored ? mirrorDirection( rotated ) : rotated;
}

function getLocalProperties( properties, unitProperties, frame ) { // Translates the properties of a unit into those seen by a player, without the missing ones. The second argument describes them: see GameModule.unitProperties //
    console.assert( properties && unitProperties, "Null argument found on function", properties, unitProperties );
    /* Without a player, they stay as they are */
    let localProperties = {};
    for ( let name in unitProperties ) {
        let value = properties[ name ] ?? null;
        if ( value !== null ) localProperties[ name ] = ( unitProperties[ name ].isDirection && frame ) ? globalToLocalDirection( value, frame ) : value;
    }
    return localProperties;
}

function getLevelsOfProperties( properties, playerProperties, unitsNumber ) { // Gets what a trained player knows about its own properties: one number for each level, 1 if the property has reached it and 0 otherwise. The second argument describes them: see GameModule.playerProperties //
    console.assert( properties && playerProperties && Number.isInteger(unitsNumber), "Null argument found on function", properties, playerProperties, unitsNumber );
    /* The levels are meant for each unit of the player */
    return Object.keys( playerProperties ).flatMap( function( name ) {
        return playerProperties[ name ].levels.map( function( level ) { return properties[ name ] >= level*unitsNumber ? 1 : 0; } );
    } );
}

function rotateDirection( direction, sextants ) { // Rotates a direction by some sextants in clockwise order //
    console.assert( direction && Number.isInteger(sextants), "Null argument found on function", direction, sextants );
    let idx = orderedDirValues.indexOf( direction );
    if ( idx === -1 ) return direction; // "north" (hold) or unknown — leave unchanged
    let newIdx = ((idx + sextants) % 6 + 6) % 6; // handle negative sextants
    return orderedDirValues[ newIdx ];
}

// FACTIONS — who owns a unit, as seen by some player //

const Faction = Object.freeze({ // The stylesheet decides how each faction looks like, through the CSS classes "is-self", "is-first-enemy", and so on //
    "Self":        "self",         /* the player who is looking at the board */
    "FirstEnemy":  "first-enemy",  /* first opponent */
    "SecondEnemy": "second-enemy", /* second opponent */
    "Neutral":     "neutral"       /* the "Resource" player */
});
const orderedFactions = [ Faction.Self, Faction.FirstEnemy, Faction.SecondEnemy ]; // factions of the competing players as seen by the first one, in order of seat

function swapFactionForRecipient( faction, recipientFaction ) { // Converts a faction as seen by the first player into the same faction as seen by some recipient, who always sees itself as Faction.Self. Neutral units are always neutral, unless the recipient is neutral itself //
    console.assert( faction && recipientFaction, "Null argument found on function", faction, recipientFaction );
    if ( faction === recipientFaction ) {
        return Faction.Self;
    } else if ( faction === Faction.Self ) {
        return recipientFaction;
    } else {
        return faction;
    }
}

// EMOTICONS — the units have no name, they are identified by an emoticon //

const unitEmojis = Object.freeze( [ // There must be enough of them to avoid repetitions on any map of reasonable size //
    /* The pieces show them in one colour only. Hence, leave out those that are too thin, those that cannot be recognised by their shape, and those that look like another one */
    /* Vehicles */
    "🚀", "🛸", "🚁", "✈️", "🚂", "🚲", "⛵", "⚓", "🚗", "🏎️", "🛵", "🛳️",
    "🚌", "🚑", "🚜", "🛴", "🛹", "🚠", "🛺", "🛷", "🎡",
    /* Tools and weapons */
    "🔨", "🪓", "🔧", "⚔️", "🛡️", "🏹", "🔱", "⚙️", "🧲", "📡", "🪜", "🧰",
    "🧯", "🪤", "🔬", "🔭", "💣", "✂️", "📌", "🧹",
    /* Household */
    "🔑", "🔒", "💡", "🕯️", "⏰", "⌛", "🧭", "🪣", "🪑", "🛏️", "🛁", "🪞",
    "📞", "📷", "🎥", "💻", "🕹️", "📖", "✉️", "📫", "🌡️", "☂️", "🧸", "🪆",
    "🪴", "🏺", "🍽️",
    /* Treasures, music, and games */
    "💎", "🏆", "👑", "💍", "💰", "🪙", "🔔", "📢", "🎲", "🎯", "🎺", "🪁",
    "🎈", "🎁", "🧩", "🎸", "🥁", "🎷", "🎹", "🎤", "🎧", "🎳", "🏀", "⚽",
    "🏈", "⚾", "🏓", "⛸️", "🎣", "🔮", "🃏", "♟️", "🪀",
    /* Clothes */
    "🎩", "🧢", "⛑️", "👓", "🧤", "🧦", "👠", "🥾", "👖", "👕", "👜",
    /* Places and nature */
    "🏰", "🗼", "⛩️", "⛺", "🏠", "⛲", "🌋", "🏔️", "⚡", "❄️", "🔥", "💧",
    "🌈", "🌙", "⭐", "☀️", "☁️", "🌪️", "🪐", "🌵", "🌲", "🌴", "🍁", "🌻",
    "🍄", "🐚", "🪶",
    /* Food */
    "🍎", "🍌", "🍇", "🍓", "🍒", "🍍", "🍉", "🍋", "🥑", "🥕", "🌽", "🌶️",
    "🍆", "🧄", "🥐", "🥨", "🥚", "🍔", "🍕", "🌮", "🍿", "🍩", "🍪", "🎂",
    "🍭", "🍯", "☕"
] );

// GAME EVENTS — shared by the server and the replay viewer //

class GameEvent { // Represents what happened to one unit during one round. Events are calculated from recorded units and intents only, so that live games and replays always agree //
    // INSTANCE PROPERTIES //
    eventType; // type of this event
    unitId; // ID of the unit this event is about
    fromX; // coordinate X of the cell where the intent started from. For a converted unit, it is the cell of its attacker
    fromY; // coordinate Y of the cell where the intent started from. For a converted unit, it is the cell of its attacker
    toX; // coordinate X of the cell targeted by the intent
    toY; // coordinate Y of the cell targeted by the intent
    direction; // direction of the intent. A converted unit inherits the direction of its attacker
    previousPlayerId = null; // ID of the player that lost the unit, in case of a conversion
    attackerUnitId = null; // ID of the unit that caused the conversion, in case of a conversion

    // STATIC PROPERTIES //
    static Type = Object.freeze({
        "Moved":       "Moved",       /* the unit moved to another cell */
        "Held":        "Held",        /* the unit held its position */
        "Defended":    "Defended",    /* the unit stayed in its cell and defended a friendly unit */
        "Captured":    "Captured",    /* the unit stayed in its cell and converted another unit */
        "Converted":   "Converted",   /* the unit was converted to another player */
        "Withdrawn":   "Withdrawn",   /* the unit stayed in its cell, because it spent the round in another way. It depends on the module */
        "DeniedLoop":  "DeniedLoop",  /* the unit was denied because its intent was part of a loop */
        "DeniedHole":  "DeniedHole",  /* the unit was denied because it targeted a hole */
        "DeniedBlock": "DeniedBlock"  /* the unit was denied because it was blocked by some other unit */
    });

    // CONSTRUCTOR //
    constructor( eventType, intent ) {
        console.assert( eventType && intent, "Null argument found on constructor", eventType, intent );
        this.eventType = eventType;
        this.unitId = intent.unitId;
        this.fromX = intent.fromX;
        this.fromY = intent.fromY;
        this.toX = intent.toX;
        this.toY = intent.toY;
        this.direction = intent.direction;
    }

    // FUNCTIONS //
    static getEventsOfRound( previousUnits, units, intents ) { // Gets the events of some round, one per intent. The arguments are the units before the round, the units after the round, and the intents of the round //
        console.assert( previousUnits && units && intents, "Null argument found on function", previousUnits, units, intents );
        // Map each unit to its previous owner //
        let unitIdToPreviousPlayerId = {};
        previousUnits.forEach( function( unit ) {
            unitIdToPreviousPlayerId[ unit.id ] = unit.playerId;
        } );

        // Map each unit and each cell to the unit after the round //
        let unitIdToUnit = {};
        let cellIdToUnit = {};
        units.forEach( function( unit ) {
            unitIdToUnit[ unit.id ] = unit;
            cellIdToUnit[ [unit.x,unit.y].toString() ] = unit;
        } );

        // Find all the converted units //
        let convertedUnitIds = {};
        units.forEach( function( unit ) {
            let previousPlayerId = unitIdToPreviousPlayerId[ unit.id ];
            if ( previousPlayerId && previousPlayerId !== unit.playerId ) {
                convertedUnitIds[ unit.id ] = true;
            }
        } );

        // Decide the event type of each intent //
        let events = intents.map( function( intent ) {
            let unit = unitIdToUnit[ intent.unitId ];
            let targetUnit = cellIdToUnit[ [intent.toX,intent.toY].toString() ];
            let isConverted = convertedUnitIds[ unit.id ];
            let isTargetConverted = targetUnit && convertedUnitIds[ targetUnit.id ];
            let eventType = GameEvent.getEventType( intent, unit, targetUnit, isConverted, isTargetConverted );
            return new GameEvent( eventType, intent );
        } );

        // Include the details of the conversions. A converted unit has the intent of its attacker, which is still in its cell. If many units captured it together, that is one of them //
        events.forEach( function( event ) {
            if ( event.eventType === GameEvent.Type.Converted ) {
                event.previousPlayerId = unitIdToPreviousPlayerId[ event.unitId ];
                event.attackerUnitId = cellIdToUnit[ [event.fromX,event.fromY].toString() ]?.id || null;
            }
        } );
        return events;
    }
    static getKnownEvents( events, playerId, visibleUnitIds ) { // Gets the events that a player is allowed to know. The last argument is the set of the units seen by the player after the round //
        console.assert( events && playerId && visibleUnitIds, "Null argument found on function", events, playerId, visibleUnitIds );
        let knownEvents = [];
        events.forEach( function( event ) {
            let isLostUnit = ( event.previousPlayerId === playerId );
            if ( isLostUnit ) {
                // FAIRNESS: a player always knows how a unit was lost //
                knownEvents.push( event );
            } else if ( visibleUnitIds[ event.unitId ] ) {
                // SIGHT: a player knows the intents of all the units in sight //
                let isAttackerHidden = event.attackerUnitId && !visibleUnitIds[ event.attackerUnitId ];
                knownEvents.push( isAttackerHidden ? event.cloneWithoutAttacker() : event );
            }
            /* ZERO-KNOWLEDGE: a player does not know anything else */
        } );
        return knownEvents;
    }
    static getEventType( intent, unit, targetUnit, isConverted, isTargetConverted ) { // Gets the type of event generated by some intent. The target unit is the one occupying the targeted cell after the round, if any //
        console.assert( intent && unit, "Null argument found on function", intent, unit );
        if ( isConverted ) {
            return GameEvent.Type.Converted;
        } else if ( intent.outcome === "Withdrawn" ) {
            return GameEvent.Type.Withdrawn;
        } else if ( intent.outcome === "Denied" ) {
            switch( intent.denyReason ) {
                case "CircularLoop":
                    return GameEvent.Type.DeniedLoop;
                case "MovementHole":
                    return GameEvent.Type.DeniedHole;
                default: /* This includes all the recordings before version 2, since they have no reason */
                    return GameEvent.Type.DeniedBlock;
            }
        } else if ( targetUnit === unit ) {
            let isSameCell = intent.fromX === intent.toX && intent.fromY === intent.toY;
            return isSameCell ? GameEvent.Type.Held : GameEvent.Type.Moved;
        } else if ( isTargetConverted ) {
            return GameEvent.Type.Captured;
        } else if ( targetUnit && targetUnit.playerId === unit.playerId ) {
            return GameEvent.Type.Defended;
        } else {
            return GameEvent.Type.Held; /* This happens only when the targeted unit is invulnerable */
        }
    }
    static isDenied( eventType ) { // Returns true if the event type is about a denied intent //
        console.assert( eventType, "Null argument found on function", eventType );
        return eventType === GameEvent.Type.DeniedLoop || eventType === GameEvent.Type.DeniedHole || eventType === GameEvent.Type.DeniedBlock;
    }

    // METHODS //
    cloneWithoutAttacker() { // Clones the event of a converted unit, but without any detail about its attacker //
        let event = new GameEvent( this.eventType, this );
        event.fromX = this.toX;
        event.fromY = this.toY;
        event.direction = null;
        event.previousPlayerId = this.previousPlayerId;
        return event;
    }
}

// SEEDED PRNG — xoshiro128** (deterministic, reproducible games) //

class SeededRandom { // Random number generator that always gives the same sequence from the same seed //
    /* REMARK: this is known as "xoshiro128**" (Blackman and Vigna, 2018). Its state is initialised by "splitmix32" */

    // INSTANCE PROPERTIES //
    #s0; #s1; #s2; #s3; // state of the generator, made of four 32-bit integers

    // CONSTRUCTOR //
    constructor( seed ) {
        seed = seed | 0;
        function splitmix32() {
            seed += 0x9E3779B9 | 0;
            let z = seed;
            z = Math.imul(z ^ (z >>> 16), 0x85EBCA6B);
            z = Math.imul(z ^ (z >>> 13), 0xC2B2AE35);
            return (z ^ (z >>> 16)) >>> 0;
        }
        this.#s0 = splitmix32();
        this.#s1 = splitmix32();
        this.#s2 = splitmix32();
        this.#s3 = splitmix32();
    }

    // METHODS //
    next() { // Gets a random number between 0 (included) and 1 (excluded), like Math.random() //
        let s0 = this.#s0, s1 = this.#s1, s2 = this.#s2, s3 = this.#s3;
        let result = Math.imul(s1, 5);
        result = Math.imul(result << 7 | result >>> 25, 9) >>> 0;
        let t = s1 << 9;
        s2 ^= s0; s3 ^= s1; s1 ^= s2; s0 ^= s3;
        s2 ^= t;
        s3 = s3 << 11 | s3 >>> 21;
        this.#s0 = s0; this.#s1 = s1; this.#s2 = s2; this.#s3 = s3;
        return result / 4294967296;
    }
}

function getSearch( nameToValue ) { // Gets the last part of a URL with some parameters, such as "?a=1&b=2" //
    console.assert( nameToValue, "Null argument found on function", nameToValue );
    /* Commas and colons are valid in a URL, so lists and addresses are easier to read and to edit */
    let text = new URLSearchParams( nameToValue ).toString().replace( /%2C/g, "," ).replace( /%3A/g, ":" );
    return text ? "?" + text : "";
}

function generateUUID() { // Generates a random UUID v4 //
    if ( typeof crypto !== "undefined" && crypto.randomUUID ) return crypto.randomUUID();
    /* REMARK: browsers do not provide the function above to the pages loaded with plain HTTP */
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace( /[xy]/g, function( character ) {
        let digit = Math.floor( Math.random() * 16 );
        return ( character === "x" ? digit : ( digit & 0x3 | 0x8 ) ).toString( 16 );
    } );
}

// DIHEDRAL (D6) SYMMETRY — shared by Snowflake and Kaleido //

function getSnowflakeSymmetryCoords( x, y ) { // Gets all the coordinates that are symmetric to the given ones: six rotations, and their six reflections (called "twins") //
    console.assert( Number.isInteger(x) && Number.isInteger(y), "Invalid argument found on function", x, y );
    /* This is the orbit of a point under the dihedral group D6. The coordinates are not canonical: use map.getCell() to find their cells */
    return [
        /*northEast*/     [    x,    y ],
        /*north    */     [   -y,  x+y ],
        /*northWest*/     [ -x-y,    x ],
        /*southWest*/     [   -x,   -y ],
        /*south    */     [    y, -x-y ],
        /*southEast*/     [  x+y,   -x ],
        /*northEastTwin*/ [    y,    x ],
        /*northTwin*/     [   -x,  x+y ],
        /*northWestTwin*/ [ -x-y,    y ],
        /*southWestTwin*/ [   -y,   -x ],
        /*southTwin*/     [    x, -x-y ],
        /*southEastTwin*/ [  x+y,   -y ]
    ];
}
