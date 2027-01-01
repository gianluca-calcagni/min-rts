"use strict";

// What the programs in Node.js have in common: the scripts of the game, which are the same as those of the pages, and its modules.

const fs = require( "fs" );
const path = require( "path" );
const vm = require( "vm" );

const SOURCE_FOLDER = path.join( __dirname, ".." );
const MODULES_FOLDER = path.join( __dirname, "..", "..", "modules" );
const scriptNames = [ "shared/utils.js", "shared/connection.js", "server/domain.js", "server/roundReview.js", "server/gameModule.js", "server/neuralNetwork.js", "server/bots.js", "server/gameSettings.js", "server/serverSideController.js", "server/gameBatch.js", "server/serverTerminal.js" ];

// FUNCTIONS //

function loadScripts( exportedNames, otherScriptNames = [] ) { // Loads the scripts of the game, and gets a map from name to class or function //
    /* They are not modules of JavaScript, so they share one scope, separated from the one of Node.js */
    return vm.compileFunction( [ ...scriptNames, ...otherScriptNames ].map( function( scriptName ) {
        return fs.readFileSync( path.join( SOURCE_FOLDER, scriptName ), "utf8" );
    } ).join( "\n" ) + "\nreturn { " + exportedNames.join( ", " ) + " };", [], { filename: "game-scripts.js" } )();
}
function loadGameModules( GameModule, folder = MODULES_FOLDER ) { // Defines all the modules of a folder, and gets the paths of their files module.js //
    let modulePaths = [];
    fs.readdirSync( folder, { withFileTypes: true } ).forEach( function( entry ) {
        let modulePath = path.join( folder, entry.name, "module.js" );
        if ( !entry.isDirectory() || !fs.existsSync( modulePath ) ) return;
        modulePaths.push( modulePath );
        [ modulePath, path.join( folder, entry.name, "model.js" ) ].filter( fs.existsSync ).forEach( function( fileName ) {
            try {
                GameModule.read( fs.readFileSync( fileName, "utf8" ) );
            } catch ( e ) {
                throw new Error( "There is a mistake in " + fileName + ". " + e.message );
            }
        } );
    } );
    return modulePaths;
}
function runSafely( action ) { // Runs a function that might never end, such as the check of some new rules. If it takes too long, it throws an error //
    vm.runInNewContext( "action()", { action: action }, { timeout: 5000 } );
}

module.exports = { MODULES_FOLDER, loadScripts, loadGameModules, runSafely };
