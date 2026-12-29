#!/usr/bin/env node
"use strict";

// The laboratory: it tells in about a minute what some rules cause, compared with the rules of the game. It needs Node.js, and no other package.
//
// Usage: node lab.js [<option>=<value> …]
//   node lab.js                                    try the rules of the game
//   node lab.js rules=myRules.js                   compare some other rules with those of the game
//   node lab.js rules=myRules.js map=myMap.txt     try only one map
//   node lab.js map=assets/maps/pincer.txt games=3 recordings=recordings/lab    record the games too, so that they can be watched
//   node lab.js replay=assets/replays/01.jsonl     list the tactics that occur in a recording

const fs = require( "fs" );
const path = require( "path" );
const { DEFAULT_RULES, loadScripts, runSafely } = require( "./src/server/nodeScripts.js" );
const { GameSettings, Rule, DesignedMap, FairnessCheck, Laboratory } = loadScripts( [ "GameSettings", "Rule", "DesignedMap", "FairnessCheck", "Laboratory" ], [ "lab/teams.js", "lab/laboratory.js" ] );

const MAPS_FOLDER = path.join( __dirname, "assets", "maps" );
const WHOLE_GAMES = { "Hunter": { gamesNumber: 20, maxRounds: 300 }, "Trained": { gamesNumber: 10, maxRounds: 300 } };

// FUNCTIONS //

function readArguments( args ) { // Gets a map from the name of each option to its text //
    let options = { rules: "", map: "", games: "40", recordings: "", replay: "" };
    args.forEach( function( arg ) {
        let nameToText = GameSettings.parse( arg );
        let name = Object.keys( nameToText )[ 0 ];
        if ( !Object.hasOwn( options, name ) ) throw new Error( "There is no option called \"" + name + "\". Choose from: " + Object.keys( options ).join( ", " ) );
        options[ name ] = nameToText[ name ];
    } );
    return options;
}

function readRules( fileName ) { // Reads the rules in a file. If they are not valid, it throws an error //
    let rules;
    runSafely( function() { rules = Rule.read( fs.readFileSync( fileName, "utf8" ) ); } );
    return rules;
}

function createRecorder( folder, name ) { // Records a game into a file, which is written at the end of the game //
    let lines = [];
    return {
        write: function( line ) { lines.push( line ); },
        close: function() {
            fs.mkdirSync( folder, { recursive: true } );
            fs.writeFileSync( path.join( folder, name + ".jsonl" ), lines.join( "\n" ) + "\n" );
        }
    };
}

function print( title, getAnswers, laboratories ) { // Prints some answers, with one line for each version of the rules. The argument getAnswers gets a map from question to answer //
    console.log( "\n" + title );
    let answers = laboratories.map( function( { laboratory } ) { return getAnswers( laboratory ); } );
    for ( let question in answers[ 0 ] ) {
        if ( laboratories.length === 1 ) {
            console.log( "  " + question + ": " + answers[ 0 ][ question ] );
        } else {
            console.log( "  " + question );
            if ( answers[ 0 ][ question ] === answers[ 1 ][ question ] ) {
                console.log( "    no difference: " + answers[ 0 ][ question ] );
            } else {
                laboratories.forEach( function( { name }, index ) { console.log( "    " + name + ": " + answers[ index ][ question ] ); } );
            }
        }
    }
}

function printTactics( fileName ) { // Prints the tactics that occur in a recording //
    let tactics = Laboratory.findTactics( fs.readFileSync( fileName, "utf8" ) );
    tactics.forEach( function( { round, tactic, unitId, playerId, x, y } ) { console.log( "Round " + round + ": " + tactic + " by " + playerId + ", about the unit " + unitId + " in the cell " + x + "," + y ); } );
    console.log( tactics.length + " found" );
}

function tryRules( options ) { // Prints the whole report //
    let gamesNumber = Number( options.games );
    if ( !Number.isInteger( gamesNumber ) || gamesNumber < 1 ) throw new Error( "games must be a positive number" );

    // The rules of the game always come first, as a comparison //
    let laboratories = [ DEFAULT_RULES, ...( options.rules ? [ options.rules ] : [] ) ].map( function( fileName, index ) {
        let name = index === 0 ? "standard" : path.basename( fileName );
        return { name: name, laboratory: new Laboratory( readRules( fileName ), function( gameName ) {
            return options.recordings ? createRecorder( options.recordings, path.parse( name ).name + "-" + gameName ) : null;
        } ) };
    } );
    laboratories.forEach( function( { name, laboratory } ) {
        console.log( "Rules " + name + " (" + Rule.getFingerprint( laboratory.rules ) + "): " + laboratory.rules.map( function( rule ) { return rule.name; } ).join( ", " ) );
    } );

    let mapFiles = options.map ? [ options.map ] : fs.readdirSync( MAPS_FOLDER ).filter( function( fileName ) { return fileName.endsWith( ".txt" ); } ).map( function( fileName ) { return path.join( MAPS_FOLDER, fileName ); } );
    let maps = mapFiles.map( function( fileName ) { return new DesignedMap( path.parse( fileName ).name, fs.readFileSync( fileName, "utf8" ) ); } );
    print( "FAIRNESS", function( laboratory ) { return FairnessCheck.run( laboratory.rules ); }, laboratories );
    maps.forEach( function( map ) {
        print( "MAP " + map.name + ". " + map.question, function( laboratory ) { return laboratory.tryMap( map, gamesNumber ); }, laboratories );
    } );
    if ( !options.map ) print( "WHOLE GAMES. Three equal players on the usual maps, stopped after 300 rounds", function( laboratory ) {
        return Object.fromEntries( Object.entries( WHOLE_GAMES ).map( function( [ type, { gamesNumber, maxRounds } ] ) { return [ type, laboratory.tryWholeGames( type, gamesNumber, maxRounds ) ]; } ) );
    }, laboratories );
}

// PROGRAM //

console.assert = function() {}; // the checks of the arguments would take almost half of the time
try {
    let options = readArguments( process.argv.slice( 2 ) );
    if ( options.replay ) printTactics( options.replay ); else tryRules( options );
} catch ( e ) {
    console.error( e.message );
    process.exit( 1 );
}
