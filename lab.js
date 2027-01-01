#!/usr/bin/env node
"use strict";

// The laboratory: it tells in about a minute what some rules cause, compared with the rules of the game. It needs Node.js, and no other package.
//
// Usage: node lab.js [<option>=<value> …]
//   node lab.js                                    try the standard game
//   node lab.js majority=false                     compare it with the same game, but with other options of its rules
//   node lab.js module=facing                      compare a module with the one that it starts from
//   node lab.js module=facing front=3              the same, with other options
//   node lab.js module=facing map=myMap.txt        try only one map
//   node lab.js map=modules/standard/maps/pincer.txt games=3 record=true    record the games too, so that they can be watched: see modules/standard/recordings/lab/
//   node lab.js replay=modules/facing/recordings/hunt.jsonl                              list the tactics that occur in a recording
//   node lab.js replay=modules/facing/recordings/hunt.jsonl rounds=76-78 around=-1,7     describe some rounds with a drawing, close to a cell or everywhere

const fs = require( "fs" );
const path = require( "path" );
const { MODULES_FOLDER, loadScripts, loadGameModules, runSafely } = require( "./src/server/nodeScripts.js" );
const { GameModule, GameSettings, DesignedMap, FairnessCheck, Laboratory, TextReplay } = loadScripts( [ "GameModule", "GameSettings", "DesignedMap", "FairnessCheck", "Laboratory", "TextReplay" ], [ "lab/teams.js", "lab/laboratory.js", "lab/textReplay.js" ] );

const WHOLE_GAMES = { "Hunter": { gamesNumber: 20, maxRounds: 300 }, "Trained": { gamesNumber: 10, maxRounds: 300 } };

// FUNCTIONS //

function readArguments( args ) { // Splits the arguments between those about this program and those about the rules. Both are maps from the name of an option to its text //
    let options = { module: "", modules: MODULES_FOLDER, map: "", games: "40", record: "false", replay: "", rounds: "", around: "" };
    let tuningTexts = {};
    args.forEach( function( arg ) {
        let nameToText = GameSettings.parse( arg );
        let name = Object.keys( nameToText )[ 0 ];
        if ( Object.hasOwn( options, name ) ) options[ name ] = nameToText[ name ]; else tuningTexts[ name ] = nameToText[ name ];
    } );
    return { options, tuningTexts };
}

function getModule( name ) { // Gets a module. If it is not valid, it throws an error //
    let gameModule;
    runSafely( function() { gameModule = GameModule.get( name || undefined ); } );
    return gameModule;
}

function getMapFiles( gameModule, folder ) { // Gets the paths of the maps designed for a module, together with those of the module it starts from //
    if ( !gameModule ) return [];
    let mapsFolder = path.join( folder, gameModule.name, "maps" );
    let fileNames = fs.existsSync( mapsFolder ) ? fs.readdirSync( mapsFolder ).filter( function( fileName ) { return fileName.endsWith( ".txt" ); } ) : [];
    return [ ...getMapFiles( gameModule.base, folder ), ...fileNames.map( function( fileName ) { return path.join( mapsFolder, fileName ); } ) ];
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

function print( title, getAnswers, laboratories ) { // Prints some answers, with one line for each module, or for each choice of its options. The argument getAnswers gets a map from question to answer //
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

function printReplay( options ) { // Prints what happened in some rounds of a recording, or the list of all the tactics that occur in it //
    let replay = new TextReplay( fs.readFileSync( options.replay, "utf8" ) );
    console.log( replay.describePlayers() );
    if ( options.rounds ) {
        let range = options.rounds.match( /^(\d+)(?:-(\d+))?$/ ), center = options.around.match( /^(-?\d+),(-?\d+)$/ );
        if ( !range ) throw new Error( "Write the rounds as rounds=12, or rounds=12-15" );
        if ( options.around && !center ) throw new Error( "Write the coordinates of a cell as around=3,-2" );
        for ( let round = Number( range[ 1 ] ); round <= Number( range[ 2 ] || range[ 1 ] ); ++round ) {
            console.log( "\n" + replay.describeRound( round, center ? center.slice( 1 ).map( Number ) : null ) );
        }
        return;
    }
    if ( options.around ) throw new Error( "The option around needs the option rounds" );
    let tactics = replay.getTactics(), numbers = {};
    tactics.forEach( function( { round, tactic, unitId, playerId, x, y } ) {
        console.log( "Round " + round + ": " + tactic + " by " + playerId + ", about the unit " + unitId + " in the cell " + x + "," + y );
        numbers[ tactic ] = ( numbers[ tactic ] || 0 ) + 1;
    } );
    console.log( tactics.length + " found" + ( tactics.length > 0 ? ": " + Object.entries( numbers ).map( function( [ tactic, number ] ) { return tactic + " " + number; } ).join( ", " ) : "" ) );
}

function tryModule( options, tuningTexts ) { // Prints the whole report //
    let gamesNumber = Number( options.games );
    if ( !Number.isInteger( gamesNumber ) || gamesNumber < 1 ) throw new Error( "games must be a positive number" );
    if ( ![ "true", "false" ].includes( options.record ) ) throw new Error( "record must be true or false" );
    let triedModule = getModule( options.module );
    for ( let name in tuningTexts ) {
        if ( !Object.hasOwn( triedModule.options, name ) ) throw new Error( "There is no option called \"" + name + "\". Choose from: " + [ ...Object.keys( options ), ...Object.keys( triedModule.options ) ].join( ", " ) );
    }

    // What to compare it with comes first: either the module that it starts from, or the same one with its default options //
    function getVersion( gameModule, names ) {
        let texts = Object.fromEntries( names.map( function( name ) { return [ name, tuningTexts[ name ] ]; } ) );
        let settings = new GameSettings( gameModule.name ).getCopyWith( texts );
        return { name: [ gameModule.name, ...names.map( function( name ) { return name + "=" + settings.get( name ); } ) ].join( " " ), gameModule: gameModule, tuning: settings.getGameConfig().tuning };
    }
    let names = Object.keys( tuningTexts );
    let comparedModule = triedModule.base || getModule();
    let versions = [ getVersion( triedModule, names ) ];
    if ( comparedModule !== triedModule ) { /* the options that they share are the same for both, so that the only difference is the module */
        versions.unshift( getVersion( comparedModule, names.filter( function( name ) { return Object.hasOwn( comparedModule.options, name ); } ) ) );
    } else if ( names.length > 0 ) {
        versions.unshift( getVersion( triedModule, [] ) );
    }
    let laboratories = versions.map( function( { name, gameModule, tuning } ) {
        return { name: name, laboratory: new Laboratory( gameModule, function( gameName ) {
            return options.record === "true" ? createRecorder( path.join( options.modules, gameModule.name, "recordings", "lab" ), name.replaceAll( " ", "-" ) + "-" + gameName ) : null;
        }, tuning ) };
    } );
    laboratories.forEach( function( { name, laboratory } ) {
        console.log( "Module " + name + " (" + laboratory.module.fingerprint + "): " + laboratory.module.rules.map( function( rule ) { return rule.name; } ).join( ", " ) );
    } );

    let mapFiles = options.map ? [ options.map ] : getMapFiles( triedModule, options.modules );
    let maps = mapFiles.map( function( fileName ) { return new DesignedMap( path.parse( fileName ).name, fs.readFileSync( fileName, "utf8" ) ); } );
    print( "FAIRNESS", function( laboratory ) { return FairnessCheck.run( laboratory.module, laboratory.tuning ); }, laboratories );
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
    let { options, tuningTexts } = readArguments( process.argv.slice( 2 ) );
    loadGameModules( GameModule, options.modules );
    if ( options.replay ) printReplay( options ); else tryModule( options, tuningTexts );
} catch ( e ) {
    console.error( e.message );
    process.exit( 1 );
}
