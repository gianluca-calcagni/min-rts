"use strict";

// What the programs in Node.js have in common: the scripts of the game, which are the same as those of the pages.

const fs = require( "fs" );
const path = require( "path" );
const vm = require( "vm" );

const SOURCE_FOLDER = path.join( __dirname, ".." );
const DEFAULT_RULES = path.join( __dirname, "rules.js" ); // the file with the rules of the game
const scriptNames = [ "shared/utils.js", "shared/connection.js", "server/domain.js", "server/rules.js", "server/neuralNetwork.js", "server/trainedModel.js", "server/bots.js", "server/gameSettings.js", "server/serverSideController.js", "server/gameBatch.js", "server/serverTerminal.js" ];

// FUNCTIONS //

function loadScripts( exportedNames, otherScriptNames = [] ) { // Loads the scripts of the game, and gets a map from name to class or function //
    /* They are not modules, so they share one scope, separated from the one of Node.js */
    return vm.compileFunction( [ ...scriptNames, ...otherScriptNames ].map( function( scriptName ) {
        return fs.readFileSync( path.join( SOURCE_FOLDER, scriptName ), "utf8" );
    } ).join( "\n" ) + "\nreturn { " + exportedNames.join( ", " ) + " };", [], { filename: "game-scripts.js" } )();
}
function runSafely( action ) { // Runs a function that might never end, such as the check of some new rules. If it takes too long, it throws an error //
    vm.runInNewContext( "action()", { action: action }, { timeout: 5000 } );
}

module.exports = { DEFAULT_RULES, loadScripts, runSafely };
