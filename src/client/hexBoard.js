"use strict";

// Board shared by the game (clientSideController.js) and by the replay viewer (replayController.js).
// This file must be loaded after utils.js, and before both of them.

// DIRECTION UTILITIES //

const StepDirection = Object.freeze({ // The direction of a step from a cell to an adjacent one //
    "North":     "north",      /* the unit holds its position */
    "NorthEast": "north-east", /* the unit goes to the north-east */
    "East":      "east",       /* the unit goes to the east */
    "SouthEast": "south-east", /* the unit goes to the south-east */
    "South":     "south",      /* no unit can go to the south */
    "SouthWest": "south-west", /* the unit goes to the south-west */
    "West":      "west",       /* the unit goes to the west */
    "NorthWest": "north-west"  /* the unit goes to the north-west */
});

const orderedDirections = [ // The directions that a unit can follow, in clockwise order //
    StepDirection.NorthEast,
    StepDirection.East,
    StepDirection.SouthEast,
    StepDirection.SouthWest,
    StepDirection.West,
    StepDirection.NorthWest
];

const directionIncrements = {}; // map: direction → increment of the coordinates [ x, y ]
directionIncrements[ StepDirection.NorthEast ] = [  0,  1 ];
directionIncrements[ StepDirection.East ]      = [  1,  0 ];
directionIncrements[ StepDirection.SouthEast ] = [  1, -1 ];
directionIncrements[ StepDirection.SouthWest ] = [  0, -1 ];
directionIncrements[ StepDirection.West ]      = [ -1,  0 ];
directionIncrements[ StepDirection.NorthWest ] = [ -1,  1 ];

function rotateDirectionCW( direction ) { // Rotates a direction by one sextant in clockwise order //
    console.assert( direction, "Null argument found on function", direction );
    let idx = orderedDirections.indexOf( direction );
    if ( idx === -1 ) return orderedDirections[0]; // the unit was on hold
    return orderedDirections[ (idx + 1) % 6 ];
}

function rotateDirectionCCW( direction ) { // Rotates a direction by one sextant in anti-clockwise order //
    console.assert( direction, "Null argument found on function", direction );
    let idx = orderedDirections.indexOf( direction );
    if ( idx === -1 ) return orderedDirections[5]; // the unit was on hold
    return orderedDirections[ (idx + 5) % 6 ];
}

// CLASSES //

class Position { // Represents a position, internal or external, of some board //
    // INSTANCE PROPERTIES //
    board; // reference to the parent board
    id;    // ID of this position, depending on its coordinates
    x;     // coordinate X of this position in the board
    y;     // coordinate Y of this position in the board
    cellX; // coordinate X of the cell related to this position. It is different from X beyond the edges of the map
    cellY; // coordinate Y of the cell related to this position. It is different from Y beyond the edges of the map
    cellId; // ID of the cell related to this position
    isHoleCell; // true if (and only if) the cell is known to be a hole
    value; // label of this position to show to the player
    type;  // type of this position
    adjacentCellIds = []; // IDs of the adjacent cells, across the edges of the map too

    // STATIC PROPERTIES //
    static Type = Object.freeze({
        "Hole":     "is-hole",     /* this position is a hole in the board */
        "External": "is-external", /* this position is outside of the board */
        "Border":   "is-border",   /* this position is outside of the board but confining with it */
        "Internal": "is-internal", /* this position is inside the board */
        "Xen":      "is-xen"       /* this position has some unknown type */
    });

    // CONSTRUCTOR //
    constructor( board, id, x, y ) {
        console.assert( board && id && Number.isInteger(x) && Number.isInteger(y), "Null argument found on constructor", board, id, x, y );
        this.board = board;
        this.id = id;
        this.x = x;
        this.y = y;

        // Find the cell related to this position //
        let canonical = getCanonicalCoords( x, y, board.length, board.shape );
        this.cellX = canonical[ 0 ];
        this.cellY = canonical[ 1 ];
        this.cellId = canonical.toString();
        this.value = [ this.cellX + board.length - 1, this.cellY + board.length - 1 ].toString();
        this.updateType();

        // Find the adjacent cells //
        for ( let i = 0; i < orderedDirections.length; ++i ) {
            let increment = directionIncrements[ orderedDirections[i] ];
            let adjacentCellId = getCanonicalCoords( this.cellX + increment[0], this.cellY + increment[1], board.length, board.shape ).toString();
            this.adjacentCellIds.push( adjacentCellId );
        }
    }

    // METHODS //
    updateType() { // Calculates the type of this position again. It changes only when the player discovers a hole //
        let board = this.board, x = this.x, y = this.y;
        this.isHoleCell = ( board.holeCells[ this.cellId ] === true );
        this.type = this.isHoleCell && ( board.isInternal(x,y) || board.isBorder(x,y) ) ? Position.Type.Hole :
            board.isBorder(x,y) ? Position.Type.Border :
            board.isExternal(x,y) ? Position.Type.External :
            board.isInternal(x,y) ? Position.Type.Internal :
            Position.Type.Xen;
    }
    renderType( positionElement ) { // Shows this position as a hole if the player has just discovered it (or the opposite, when a replay goes back in time). Returns true if it has just become a hole //
        console.assert( positionElement, "Null argument found on method", this, positionElement );
        let isHoleCell = ( this.board.holeCells[ this.cellId ] === true );
        if ( isHoleCell === this.isHoleCell ) return false;
        positionElement.classList.remove( this.type );
        this.updateType();
        positionElement.classList.add( this.type );
        return this.type === Position.Type.Hole;
    }
    isNearOwnPiece( piecesByCell ) { // Checks if there is a piece of the player here, or in an adjacent cell. The argument is a map: cell ID → piece //
        console.assert( piecesByCell, "Null argument found on method", this, piecesByCell );
        return [ this.cellId, ...this.adjacentCellIds ].some( function( cellId ) {
            return piecesByCell[ cellId ] && piecesByCell[ cellId ].faction === Faction.Self;
        } );
    }
}

class Board { // Represents the map on the screen, together with its borders //
    // INSTANCE PROPERTIES //
    length;   // length of the map
    shape;    // shape of the map
    diameter; // diameter of the part of the map that contains the internal positions
    degreesOfFreedom; // max degrees of freedom of the units on the map
    holeCells = {}; // set: cellId → true (holes known by the player, or all the holes)
    outerSquareLength; // length of the outer square that contains all the positions
    outerSquareHeight; // height of the outer square that contains all the positions
    firstY; // the first coordinate Y (from the bottom) of the outer square

    // STATIC PROPERTIES //
    static Shape = MapShape; // the same shapes of the maps

    // CONSTRUCTOR //
    constructor( mapConfig ) { // The argument is { length, shape, diameter, degreesOfFreedom } //
        console.assert( mapConfig && Number.isInteger(mapConfig.length) && mapConfig.shape, "Null argument found on constructor", mapConfig );
        this.length   = mapConfig.length;
        this.shape    = mapConfig.shape;
        this.diameter = mapConfig.diameter;
        this.degreesOfFreedom = mapConfig.degreesOfFreedom;

        // Apply different logic depending on the shape of the map //
        switch( this.shape ) {
            case MapShape.Hexagon:
            case MapShape.MirroredHexagon:
                this.outerSquareLength = 2*this.length + 1;
                this.outerSquareHeight = 2*this.length + 1;
                this.firstY = -this.length;
                break;
            case MapShape.Square:
                this.outerSquareLength = this.diameter + 2;
                this.outerSquareHeight = this.diameter + 2;
                this.firstY = -this.length;
                break;
            default: /*Rhombus*/
                this.outerSquareLength = this.diameter + Math.floor(this.diameter/2) + 2;
                this.outerSquareHeight = this.diameter + 2;
                this.firstY = -this.length;
                break;
        }
    }

    // METHODS //
    isInternal( x, y ) { // Returns true if (and only if) the coordinates lie inside the board //
        console.assert( Number.isInteger(x) && Number.isInteger(y), "Invalid argument found on method", this, x, y );
        let totCellsInRow = this.getTotalCellsPerRow( y );
        let firstX = this.getFirstXPerRow( y );
        return x >= firstX && x < firstX+totCellsInRow && y <= this.firstY+this.diameter && y > this.firstY;
    }
    isExternal( x, y ) { // Returns true if (and only if) the coordinates lie externally of the board //
        console.assert( Number.isInteger(x) && Number.isInteger(y), "Invalid argument found on method", this, x, y );
        return !this.isInternal(x,y);
    }
    isBorder( x, y ) { // Returns true if (and only if) the coordinates lie externally of the board, but adjacent to internal positions //
        console.assert( Number.isInteger(x) && Number.isInteger(y), "Invalid argument found on method", this, x, y );
        return this.isExternal(x,y) && (
            this.isInternal(x,y+1) || this.isInternal(x+1,y) || this.isInternal(x+1,y-1) || this.isInternal(x,y-1) || this.isInternal(x-1,y) || this.isInternal(x-1,y+1)
        );
    }
    getTotalCellsPerRow( y ) { // Gets the total number of internal positions to be found on a given row of the map //
        console.assert( Number.isInteger(y), "Invalid argument found on method", this, y );
        // Apply different logic depending on the shape of the map //
        switch( this.shape ) {
            case MapShape.Hexagon:
            case MapShape.MirroredHexagon:
                return ( y >= 0 ) ? this.diameter - y : this.diameter + y;
            default: /*Square, Rhombus*/
                return this.diameter;
        }
    }
    getFirstXPerRow( y ) { // Gets the coordinate X of the first internal position on a given row of the map //
        console.assert( Number.isInteger(y), "Invalid argument found on method", this, y );
        // Apply different logic depending on the shape of the map //
        switch( this.shape ) {
            case MapShape.Hexagon:
            case MapShape.MirroredHexagon:
                return ( y >= 0 ) ? -this.length + 1 : -this.length + 1 - y;
            case MapShape.Square:
                return ( this.diameter % 2 === 1 ) ? -Math.ceil((y-this.length)/2) + 1 : -Math.floor((y-this.length)/2) + 1;
            default: /*Rhombus*/
                return -(this.length - 1);
        }
    }
    getOffsetPerRow( y ) { // Gets the offset in respect to the actual square grid. This is combined with firstX to obtain the coordinate X of the first external position on a given row of the map //
        console.assert( Number.isInteger(y), "Invalid argument found on method", this, y );
        // Apply different logic depending on the shape of the map //
        switch( this.shape ) {
            case MapShape.Hexagon:
            case MapShape.MirroredHexagon:
                return ( this.length % 2 === 0 ) ? Math.ceil( (this.outerSquareHeight - this.getTotalCellsPerRow(y))/2 ) : Math.floor( (this.outerSquareHeight - this.getTotalCellsPerRow(y))/2 );
            case MapShape.Square:
                return ( this.diameter % 2 === 0 ) ? Math.ceil( (this.outerSquareHeight - this.diameter)/2 ) : Math.floor( (this.outerSquareHeight - this.diameter)/2 );
            default: /*Rhombus*/
                return ( this.diameter % 2 === 0 ) ? Math.ceil( (y+this.length-1)/2 ) + 1 : Math.floor( (y+this.length-1)/2 ) + 1;
        }
    }
    createRows() { // Creates all the positions to be drawn, row by row from the top //
        let rows = [];
        for ( let y = this.firstY + this.diameter + 1; y >= this.firstY; --y ) {
            let row = [];
            rows.push( row );
            let startX = this.getFirstXPerRow( y ) - this.getOffsetPerRow( y );
            for ( let x = startX; x < startX + this.outerSquareLength; ++x ) {
                row.push( new Position( this, [x,y].toString(), x, y ) );
            }
        }
        return rows;
    }
}

// RENDERING //

function createBoardElement( rows, areCoordsShown ) { // Creates the element of an empty board, given its rows of positions //
    console.assert( rows, "Null argument found on function", rows );
    /* Each position is a label with three children, always in this order: the arrow, the piece, and the cell */
    let boardElement = document.createElement( "div" );
    boardElement.classList.add( "is-board" );
    rows.forEach( function( row ) {
        let rowElement = document.createElement( "span" );
        rowElement.classList.add( "is-row" );
        row.forEach( function( position ) {
            let positionElement = document.createElement( "label" );
            positionElement.setAttribute( "for", position.id );
            positionElement.classList.add( position.type );

            // Create its children //
            let stepElement = document.createElement( "span" );
            let unitElement = document.createElement( "span" );
            let cellElement = document.createElement( "span" );
            cellElement.dataset.x = position.x;
            cellElement.dataset.y = position.y;
            cellElement.dataset.cellId = position.cellId;
            cellElement.id = position.id;
            cellElement.classList.add( "is-cell" );
            cellElement.textContent = areCoordsShown ? position.value : "";

            [ stepElement, unitElement, cellElement ].forEach( function( element ) {
                installAnimationEndCleanup( element );
                positionElement.append( element );
            } );
            rowElement.append( positionElement );
        } );
        boardElement.append( rowElement );
    } );
    return boardElement;
}

function playAnimation( element, animClass ) { // Plays an animation of the stylesheet once. If it is already running, it starts again //
    console.assert( animClass, "Null argument found on function", animClass );
    if ( !element ) return;
    element.classList.remove( animClass );
    void element.offsetWidth; // the browser must take note that the class has been removed, otherwise it would not start again
    element.classList.add( animClass );
}

function arrowClassFor( direction ) { // Gets the CSS class of the arrow towards some direction (e.g. "arrow-north-east"), or null if the unit holds //
    if ( !direction || direction === StepDirection.North ) return null;
    return "arrow-" + direction;
}

function setArrow( stepElement, direction ) { // Shows what a unit is about to do, i.e. the arrow towards some direction, or no arrow at all if the unit holds or if its order is not known. Any previous arrow is replaced //
    console.assert( stepElement, "Null argument found on function", stepElement );
    let arrowClass = arrowClassFor( direction );
    orderedDirections.map( arrowClassFor ).forEach( function( otherArrowClass ) {
        if ( otherArrowClass !== arrowClass ) stepElement.classList.remove( otherArrowClass );
    } );
    if ( arrowClass && !stepElement.classList.contains( arrowClass ) ) stepElement.classList.add( arrowClass );
}

function outcomeClassFor( eventType, direction ) { // Gets the CSS class of the sign that tells how the last intent of a unit ended (e.g. "outcome-moved"), or null if there is nothing to tell //
    if ( !direction || direction === StepDirection.North ) return null; // the unit held on purpose
    switch ( eventType ) {
        case GameEvent.Type.Moved:
            return "outcome-moved";
        case GameEvent.Type.Captured:
            return "outcome-captured";
        case GameEvent.Type.Defended:
            return "outcome-defended";
        case GameEvent.Type.Converted:
            return null; /* its direction is the one of the attacker, which has its own sign */
        default: /* Denied for any reason, or held by an invulnerable target */
            return "outcome-stopped";
    }
}

function setOutcome( positionElement, eventType, direction, previousFaction, isBrief ) { // Shows what a unit has just done, and who was its owner if it has just been converted. Any previous sign is removed. Without an event type, there is nothing to show //
    console.assert( positionElement, "Null argument found on function", positionElement );
    /* The signs of the units that show their next order too are brief, because there is no room for both */
    let previousClasses = [ ...positionElement.classList ].filter( function( name ) { return /^(outcome|toward|was)-/.test( name ); } );
    positionElement.classList.remove( "is-brief", ...previousClasses );
    let outcomeClass = eventType ? outcomeClassFor( eventType, direction ) : null;
    let isConverted = ( eventType === GameEvent.Type.Converted && previousFaction );
    if ( !outcomeClass && !isConverted ) return;
    if ( outcomeClass ) positionElement.classList.add( outcomeClass, "toward-" + direction );
    if ( isConverted ) positionElement.classList.add( "was-" + previousFaction );
    if ( isBrief ) playAnimation( positionElement, "is-brief" );
}

function playContestedAnimation( cellId ) { // Highlights an empty cell that some unit was not allowed to enter //
    console.assert( cellId, "Null argument found on function", cellId );
    /* Inside the map, the ID of a position is the same as the ID of its cell */
    playAnimation( document.getElementById( cellId ), "anim-contested" );
}

function playSpottedAnimation( faction, cellElement ) { // Highlights the cell of an enemy that has just come into sight //
    console.assert( faction && cellElement, "Null argument found on function", faction, cellElement );
    cellElement.style.setProperty( "--spotted-color", "var(--color-" + faction + ")" );
    playAnimation( cellElement, "anim-spotted" );
}

function getSpottedUnitIds( units, previousUnitIds ) { // Finds the enemies that have just come into sight, as a set of unit IDs //
    console.assert( units && previousUnitIds, "Null argument found on function", units, previousUnitIds );
    /* The units are those in sight, as a list of { unitId, faction }. The other argument is the set of those that were in sight one round ago.
    The neutral units are not a threat, so they are ignored */
    let spottedUnitIds = {};
    units.forEach( function( unit ) {
        let isEnemy = ( unit.faction === Faction.FirstEnemy || unit.faction === Faction.SecondEnemy );
        if ( isEnemy && !previousUnitIds[ unit.unitId ] ) spottedUnitIds[ unit.unitId ] = true;
    } );
    return spottedUnitIds;
}

function moveAnimClassFor( direction ) { // Gets the CSS class of the animation of a unit that moves in some direction (e.g. "anim-move-east"), or null if the unit holds //
    if ( !direction || direction === StepDirection.North || direction === StepDirection.South ) return null;
    return "anim-move-" + direction;
}

function bumpAnimClassFor( direction ) { // Gets the CSS class of the animation of a unit that could not enter the next cell (e.g. "anim-bump-east"), or null if the unit holds //
    if ( !direction || direction === StepDirection.North || direction === StepDirection.South ) return null;
    return "anim-bump-" + direction;
}

function setFactionClass( unitElement, faction ) { // Marks a piece with the CSS class of its faction (e.g. "is-first-enemy"), so that the stylesheet can decide its look //
    console.assert( unitElement && faction, "Null argument found on function", unitElement, faction );
    for ( let key in Faction ) {
        unitElement.classList.toggle( "is-" + Faction[ key ], Faction[ key ] === faction );
    }
}

function setProperties( unitElement, properties ) { // Marks a piece with the properties that its unit has in this module (e.g. data-property-facing="east"), so that the stylesheet of the module can show them. Any previous one is removed //
    console.assert( unitElement && properties, "Null argument found on function", unitElement, properties );
    unitElement.getAttributeNames().forEach( function( attribute ) {
        if ( attribute.startsWith( "data-property-" ) ) unitElement.removeAttribute( attribute );
    } );
    for ( let name in properties ) unitElement.setAttribute( "data-property-" + name, properties[ name ] );
}

function clearPiece( unitElement, stepElement ) { // Removes a piece from its position //
    console.assert( unitElement && stepElement, "Null argument found on function", unitElement, stepElement );
    unitElement.removeAttribute( "data-label" );
    unitElement.removeAttribute( "data-unit-id" );
    unitElement.className = "";
    stepElement.className = "";
    setProperties( unitElement, {} );
}

function wearModule( description ) { // Gives this page the looks of a module. The argument comes from GameModule.getDescription(), and the older recordings do not have it //
    document.querySelectorAll( "link[data-module-style]" ).forEach( function( linkElement ) { linkElement.remove(); } );
    ( description?.styles || [] ).forEach( function( path ) {
        /* It comes from the server or from a file, so it must not lead anywhere else */
        if ( !/^[\w-]+\/[\w-]+\.css$/.test( path ) ) return;
        let linkElement = document.createElement( "link" );
        linkElement.rel = "stylesheet";
        linkElement.href = "modules/" + path;
        linkElement.setAttribute( "data-module-style", "" );
        document.head.append( linkElement );
    } );
}

function getUpdatedGhosts( ghosts, visibleCells, units ) { // Remembers where the neutral units were seen the last time, so that they can be shown as ghosts in the fog //
    console.assert( ghosts && visibleCells && units, "Null argument found on function", ghosts, visibleCells, units );
    /* It is just a reminder: a neutral unit may not be there anymore.
    The ghosts are a map: cellId → unitId. The units are those in sight, as a list of { unitId, cellId, faction } */
    let seenUnitIds = {};
    units.forEach( function( unit ) { seenUnitIds[ unit.unitId ] = true; } );

    // Forget the ghosts whose cell or whose unit is in sight again //
    let updatedGhosts = {};
    for ( let cellId in ghosts ) {
        if ( !visibleCells[ cellId ] && !seenUnitIds[ ghosts[ cellId ] ] ) {
            updatedGhosts[ cellId ] = ghosts[ cellId ];
        }
    }

    // Take note of the neutral units in sight //
    units.forEach( function( unit ) {
        if ( unit.faction === Faction.Neutral ) updatedGhosts[ unit.cellId ] = unit.unitId;
    } );
    return updatedGhosts;
}

function renderGhost( unitId, label, faction, unitElement, stepElement ) { // Shows the ghost of a unit in a cell that is not visible //
    console.assert( unitId && label && faction && unitElement && stepElement, "Null argument found on function", unitId, label, faction, unitElement, stepElement );
    unitElement.className = "is-piece is-ghost";
    unitElement.dataset.label = label;
    unitElement.dataset.unitId = unitId;
    setFactionClass( unitElement, faction );
    stepElement.className = "";
    setProperties( unitElement, {} );
}

function playEventAnimation( eventType, direction, faction, previousFaction, unitElement, stepElement ) { // Plays the animation of a game event on a piece. The events without animation are ignored //
    console.assert( eventType && faction && unitElement && stepElement, "Null argument found on function", eventType, faction, unitElement, stepElement );
    if ( eventType === GameEvent.Type.Converted ) {
        /* The piece flashes with the looks of its new and of its previous faction */
        unitElement.style.setProperty( "--attacker-color", "var(--color-" + faction + ")" );
        unitElement.style.setProperty( "--defender-color", "var(--color-" + previousFaction + ")" );
        playAnimation( unitElement, "anim-converted" );
    } else if ( GameEvent.isDenied( eventType ) ) {
        playAnimation( unitElement, bumpAnimClassFor( direction ) || "anim-denied" );
    } else if ( eventType === GameEvent.Type.Captured || eventType === GameEvent.Type.Defended ) {
        /* These units stay in their cell, but the player must see what they have done */
        playAnimation( unitElement, bumpAnimClassFor( direction ) );
    } else if ( eventType === GameEvent.Type.Moved ) {
        /* The arrow moves together with its piece */
        let moveClass = moveAnimClassFor( direction );
        if ( moveClass ) {
            // Clear any other move animation still in progress //
            orderedDirections.map( moveAnimClassFor ).forEach( function( otherMoveClass ) {
                if ( otherMoveClass !== moveClass ) {
                    unitElement.classList.remove( otherMoveClass );
                    stepElement.classList.remove( otherMoveClass );
                }
            } );
            playAnimation( unitElement, moveClass );
            playAnimation( stepElement, moveClass );
        }
    }
}

function installAnimationEndCleanup( element ) { // Removes each animation from an element as soon as it ends //
    console.assert( element, "Null argument found on function", element );
    /* REMARK: in the stylesheet, each animation has the same name as its CSS class */
    element.addEventListener( "animationend", function( event ) {
        if ( event.animationName.startsWith( "anim-" ) ) {
            element.classList.remove( event.animationName );
        }
    }, false );
}
