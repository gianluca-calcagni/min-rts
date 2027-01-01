"use strict";

// Recorded games as text, for whoever cannot look at the page replay.html, such as a language model.
// This file must be loaded after laboratory.js. The program is lab.js.

// CLASSES //

class TextReplay { // Describes the rounds of a recording: a drawing in the same format as the designed maps, and what the units have done. The coordinates are global //
    // INSTANCE PROPERTIES //
    rounds;   // list of the records of all the rounds
    #header;  // first line of the recording
    #map;     // the Map, with its holes
    #symbols; // map: playerId → letter of the player in the drawings
    #finder;  // the TacticFinder of this game

    // STATIC PROPERTIES //
    static DEFAULT_RADIUS = 4; // steps between the center and the edge of a drawing that does not show the whole map

    // CONSTRUCTOR //
    constructor( text ) { // If it is not a recording, it throws an error //
        console.assert( typeof text === "string", "Invalid argument found on constructor", text );
        let records = text.split( "\n" ).filter( Boolean ).map( function( line ) { return JSON.parse( line ); } );
        if ( records[ 0 ]?.type !== "header" ) throw new Error( "This is not the recording of a game" );
        this.#header = records[ 0 ];
        this.rounds = records.slice( 1 );
        this.#finder = new TacticFinder( this.#header, GameModule.get( this.#header.module?.name ) );
        this.#map = this.#finder.map;
        let playerIds = this.#header.players.map( function( player ) { return player.id; } );
        this.#symbols = Object.fromEntries( playerIds.map( function( playerId, index ) {
            return [ playerId, index === playerIds.length - 1 ? DesignedMap.Symbol.Neutral : String.fromCharCode( "A".charCodeAt( 0 ) + index ) ];
        } ) );
    }

    // METHODS //
    getTactics() { // Gets the list of all the tactics that occur: { round, tactic, unitId, playerId, x, y } //
        return this.rounds.flatMap( function( record, index ) {
            return this.#finder.find( this.#getUnitsBefore( index ), record ).tactics.map( function( tactic ) { return { round: record.n, ...tactic }; } );
        }, this );
    }
    describePlayers() { // Gets a line of text about who plays, and with which module //
        let symbols = this.#symbols;
        return this.#header.players.map( function( player ) { return symbols[ player.id ] + " = " + player.name; } ).join( ", " ) + ". Module " + ( this.#header.module?.name || GameModule.DEFAULT_NAME ) + ", rounds from " + this.rounds[ 0 ]?.n + " to " + this.rounds.at( -1 )?.n;
    }
    describeRound( roundNumber, center = null ) { // Gets the text about a round: where the units were before it, and what they have done. If there is a center, [ x, y ], it shows only what is close to it //
        console.assert( Number.isInteger( roundNumber ), "Invalid argument found on method", this, roundNumber, center );
        let index = this.rounds.findIndex( function( record ) { return record.n === roundNumber; } );
        if ( index < 0 ) throw new Error( "There is no round " + roundNumber + " in this recording" );
        if ( !center && this.#map.shape !== Map.Shape.Hexagon ) throw new Error( "Only the hexagonal maps can be drawn as a whole. Choose a cell, such as around=0,0" );
        let radius = Math.min( center ? TextReplay.DEFAULT_RADIUS : Infinity, this.#map.length - 1 );
        let centerCell = this.#map.getCell( ...( center || [ 0, 0 ] ) );
        let units = this.#getUnitsBefore( index );
        let tactics = this.#finder.find( units, this.rounds[ index ] ).tactics;
        let map = this.#map;
        function isClose( unit ) { return map.getCell( unit.x, unit.y ).distanceFrom( centerCell ) <= radius; }
        return [
            "ROUND " + roundNumber + ". Units before it: " + this.#countUnits( units, index === 0 ? this.#header : this.rounds[ index - 1 ] ),
            ...this.#draw( units, centerCell, radius ),
            ...this.#describeOrders( units, this.rounds[ index ], isClose, !!center ),
            ...tactics.filter( isClose ).map( function( tactic ) { return "  " + tactic.tactic.toUpperCase() + " by " + this.#symbols[ tactic.playerId ] + ", about the unit in " + tactic.x + "," + tactic.y; }, this )
        ].join( "\n" );
    }
    #getUnitsBefore( index ) { // Gets the units before a round, given its index in the list //
        return index === 0 ? this.#header.units : this.rounds[ index - 1 ].units;
    }
    #countUnits( units, record ) { // Gets how many units each player has, and what else it has in this module, from the record that contains them //
        return Object.keys( this.#symbols ).map( function( playerId ) {
            return this.#symbols[ playerId ] + " " + units.filter( function( unit ) { return unit.playerId === playerId; } ).length + this.#describeProperties( { properties: record.playerProperties?.[ playerId ] } );
        }, this ).join( ", " );
    }
    #draw( units, centerCell, radius ) { // Gets the lines of the drawing. Before each row there are the coordinates of its first cell //
        console.assert( units && centerCell && radius > 0, "Invalid argument found on method", this, units, centerCell, radius );
        let cellIdToSymbol = {};
        for ( let unit of units ) cellIdToSymbol[ this.#map.getCell( unit.x, unit.y ).id ] = this.#symbols[ unit.playerId ];
        let lines = [];
        for ( let y = radius; y >= -radius; --y ) {
            let cells = [];
            for ( let x = Math.max( -radius, -radius - y ); x <= Math.min( radius, radius - y ); ++x ) cells.push( this.#map.getCell( centerCell.x + x, centerCell.y + y ) );
            lines.push( cells[ 0 ].id.padStart( 8 ) + "  " + " ".repeat( Math.abs( y ) ) + cells.map( function( cell ) {
                return cellIdToSymbol[ cell.id ] || ( cell.isHole ? DesignedMap.Symbol.Hole : DesignedMap.Symbol.Empty );
            } ).join( " " ) );
        }
        return lines;
    }
    #describeOrders( units, record, isClose, isComplete ) { // Gets the lines about what the units have done. If they must not be complete, then those that have just moved or held are only counted //
        console.assert( units && record && isClose, "Null argument found on method", this, units, record, isClose );
        let symbols = this.#symbols, idToUnit = {}, idToNewUnit = {}, cellToUnit = {};
        for ( let unit of units ) {
            idToUnit[ unit.id ] = unit;
            cellToUnit[ unit.x + "," + unit.y ] = unit;
        }
        for ( let unit of record.units ) idToNewUnit[ unit.id ] = unit;
        let movesNumber = 0, holdsNumber = 0, lines = [];
        for ( let intent of record.intents ) {
            let unit = idToUnit[ intent.unitId ], newUnit = idToNewUnit[ intent.unitId ];
            if ( !isClose( unit ) ) continue;
            let isCaptured = unit.playerId !== newUnit.playerId;
            let order = intent.ownIntent || ( isCaptured ? null : intent ); // the older recordings do not know what a captured unit wanted //
            let targetId = order ? order.toX + "," + order.toY : "", targetUnit = cellToUnit[ targetId ];
            let isHolding = targetUnit === unit;
            if ( isHolding && !isCaptured ) {
                ++holdsNumber;
                continue;
            }
            let isPlainMove = order && !targetUnit && order.outcome === Intent.Outcome.Granted;
            if ( isPlainMove && !isComplete ) {
                ++movesNumber;
                continue;
            }

            let text = "  " + symbols[ unit.playerId ] + " in " + unit.x + "," + unit.y + this.#describeProperties( unit );
            if ( order ) {
                let action = isHolding ? "holds" : ( !targetUnit ? "steps" : targetUnit.playerId === unit.playerId ? "defends" : "attacks " + symbols[ targetUnit.playerId ] ) + " " + order.direction + " to " + targetId;
                let result = isHolding || isPlainMove ? "" : order.outcome === Intent.Outcome.Withdrawn ? ": it gives up, because of the module" : order.outcome === Intent.Outcome.Granted ? ": done" : ": denied" + ( order.denyReason ? " (" + order.denyReason + ")" : "" );
                text += " " + action + result;
            }
            lines.push( text + ( isCaptured ? ". CAPTURED by " + symbols[ newUnit.playerId ] : "" ) );
        }
        let others = [ movesNumber > 0 ? movesNumber + " move freely" : "", holdsNumber > 0 ? holdsNumber + " hold" : "" ].filter( Boolean ).join( ", " );
        return [ ...lines, ...( others ? [ "  The others: " + others ] : [] ) ];
    }
    #describeProperties( unit ) { // Gets what a unit, or a player, has in this module, if anything //
        let properties = Object.entries( unit.properties || {} ).map( function( [ name, value ] ) { return name + " " + value; } ).join( ", " );
        return properties ? " (" + properties + ")" : "";
    }
}
