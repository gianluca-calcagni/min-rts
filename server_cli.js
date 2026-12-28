#!/usr/bin/env node
"use strict";

// A server that anybody can reach through the network: people with a browser, trained AIs, and any other program. It can also play the games of a training program, without any network.
// It is the same server as the page server_cli.html, with the same options and the same commands, but it runs in Node.js. It needs no other package.
//
// Usage: node server_cli.js [<option>=<value> …]
//   node server_cli.js                                                  play from this computer, at http://localhost:8080
//   node server_cli.js host=0.0.0.0 port=80 players=Human,Human         accept the other computers too, and let two people play each other
//   node server_cli.js players=Human,External                           let a person play against a trained AI
//   node server_cli.js rules=myRules.js                                 play with different rules, which can be edited during the games
//   node server_cli.js training=32 players=External,External            play many games with one training program: see python/minrts/game_batch.py

const fs = require( "fs" );
const http = require( "http" );
const os = require( "os" );
const path = require( "path" );
const readline = require( "readline" );
const vm = require( "vm" );
const { ServerWebSocket } = require( "./src/server/webSocketServer.js" );

// Load the same scripts as the page. They are not modules, so they share one scope, separated from the one of Node.js //
const scriptNames = [ "shared/utils.js", "shared/connection.js", "server/domain.js", "server/rules.js", "server/neuralNetwork.js", "server/trainedModel.js", "server/bots.js", "server/gameSettings.js", "server/serverSideController.js", "server/gameBatch.js", "server/serverTerminal.js" ];
const { GameSettings, GameServer, GameBatch, Rule, ServerTerminal, RemoteConnection, getSearch } = vm.compileFunction( scriptNames.map( function( scriptName ) {
    return fs.readFileSync( path.join( __dirname, "src", scriptName ), "utf8" );
} ).join( "\n" ) + "\nreturn { GameSettings, GameServer, GameBatch, Rule, ServerTerminal, RemoteConnection, getSearch };", [], { filename: "game-scripts.js" } )();

const DEFAULT_RULES = path.join( __dirname, "src", "server", "rules.js" ); // the file with the rules of the game

// CLASSES //

class FileRecorder { // Records one game into a file. Each round is written straightaway, so nothing is lost if the server stops //
    // INSTANCE PROPERTIES //
    #fileName; // path of the file
    #file = null; // the open file. It is created together with its first line

    // CONSTRUCTOR //
    constructor( fileName ) {
        console.assert( fileName, "Null argument found on constructor", fileName );
        this.#fileName = fileName;
    }

    // METHODS //
    write( line ) { // Adds a line to the recording //
        console.assert( typeof line === "string", "Invalid argument found on method", this, line );
        if ( this.#file === null ) this.#file = fs.openSync( this.#fileName, "w" );
        fs.writeSync( this.#file, line + "\n" );
    }
    close() { // Completes the recording //
        if ( this.#file !== null ) fs.closeSync( this.#file );
    }
}

class FolderArchive { // Keeps the recordings in a folder, one file for each game //
    // INSTANCE PROPERTIES //
    #folder; // path of the folder

    // STATIC PROPERTIES //
    static FILE_PATTERN = /^minrts-([0-9a-f-]+)\.jsonl$/; // names of the files, containing the IDs of the games

    // CONSTRUCTOR //
    constructor( folder ) {
        console.assert( folder, "Null argument found on constructor", folder );
        this.#folder = folder;
    }

    // METHODS //
    createRecorder( gameId ) { // Starts a new recording //
        console.assert( gameId, "Null argument found on method", this, gameId );
        fs.mkdirSync( this.#folder, { recursive: true } );
        return new FileRecorder( path.join( this.#folder, "minrts-" + gameId + ".jsonl" ) );
    }
    getRecordings() { // Gets the list of all the recordings, from the most recent: { gameId, time } //
        if ( !fs.existsSync( this.#folder ) ) return [];
        return fs.readdirSync( this.#folder ).filter( function( fileName ) {
            return FolderArchive.FILE_PATTERN.test( fileName );
        } ).map( function( fileName ) {
            let stats = fs.statSync( path.join( this.#folder, fileName ) );
            return { gameId: fileName.match( FolderArchive.FILE_PATTERN )[ 1 ], time: stats.mtimeMs, size: stats.size };
        }, this ).filter( function( recording ) {
            return recording.size > 0; /* the server may have been stopped before the first round */
        } ).sort( function( a, b ) { return b.time - a.time; } );
    }
    read( gameId, onRead ) { // Gives the text of a recording to a function, or null if there is no such recording //
        console.assert( gameId && onRead, "Null argument found on method", this, gameId, onRead );
        let fileName = "minrts-" + gameId + ".jsonl";
        if ( !FolderArchive.FILE_PATTERN.test( fileName ) ) { /* anybody can connect to the server and ask for anything */
            onRead( null );
            return;
        }
        fs.readFile( path.join( this.#folder, fileName ), "utf8", function( error, text ) { onRead( error ? null : text ); } );
    }
}

// FUNCTIONS //

function readArguments( args ) { // Splits the arguments between those about this program and those about the games //
    console.assert( args, "Null argument found on function", args );
    let hostConfig = { port: "8080", host: "127.0.0.1", recordings: path.join( __dirname, "recordings" ), rules: DEFAULT_RULES, training: "", maxRounds: "200" };
    let settingTexts = {}; // the settings are checked all together, because some of them depend on the others
    args.forEach( function( arg ) {
        let nameToText = GameSettings.parse( arg );
        let name = Object.keys( nameToText )[ 0 ];
        if ( Object.hasOwn( hostConfig, name ) ) {
            hostConfig[ name ] = nameToText[ name ];
        } else {
            Object.assign( settingTexts, nameToText );
        }
    } );
    return { hostConfig, settings: new GameSettings().getCopyWith( settingTexts ) };
}

function handleRequest( request, response ) { // Gives the files of the game to the browsers //
    console.assert( request && response, "Null argument found on function", request, response );
    const contentTypes = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".woff2": "font/woff2", ".gif": "image/gif", ".png": "image/png", ".jsonl": "application/x-ndjson" };
    let url;
    try {
        url = new URL( request.url, "http://localhost" );
    } catch ( e ) {
        response.writeHead( 400 ).end();
        return;
    }

    // The home page is the game, connected to this server //
    if ( url.pathname === "/" ) {
        url.searchParams.set( "server", request.headers.host || "" );
        response.writeHead( 302, { "Location": "/index.html" + url.search } ).end();
        return;
    }

    // Only the pages and what they need are available: not the hidden files, and not those in the other folders //
    let isValid = /^\/([\w-]+\.html|src\/(shared|client|server)\/[\w-]+\.js|styles\/[\w-]+\.css|assets\/(fonts|gifs|events|replays)\/[\w-]+\.(woff2|gif|png|jsonl))$/.test( url.pathname ) && ( request.method === "GET" || request.method === "HEAD" );
    fs.readFile( path.join( __dirname, isValid ? url.pathname : "" ), function( error, content ) {
        if ( !isValid || error ) {
            response.writeHead( 404, { "Content-Type": "text/plain" } ).end( "Not found" );
        } else {
            response.writeHead( 200, { "Content-Type": contentTypes[ path.extname( url.pathname ) ], "Cache-Control": "no-cache", "X-Content-Type-Options": "nosniff" } ).end( content );
        }
    } );
}

function getAddresses( host, port ) { // Gets the addresses to be written in a browser //
    console.assert( host && Number.isInteger(port), "Null argument found on function", host, port );
    if ( host !== "0.0.0.0" && host !== "::" ) return [ "http://" + ( host === "127.0.0.1" ? "localhost" : host ) + ":" + port + "/" ];
    let addresses = [ "http://localhost:" + port + "/" ];
    Object.values( os.networkInterfaces() ).flat().forEach( function( network ) {
        if ( network.family === "IPv4" && !network.internal ) addresses.push( "http://" + network.address + ":" + port + "/" );
    } );
    return addresses;
}

function runSafely( action ) { // Runs a function that might never end, such as the check of some new rules. If it takes too long, it throws an error //
    console.assert( action, "Null argument found on function", action );
    vm.runInNewContext( "action()", { action: action }, { timeout: 5000 } );
}

function watchRules( fileName, server, print ) { // Changes the rules of a server as soon as their file changes, without interrupting the games //
    console.assert( fileName && server && print, "Null argument found on function", fileName, server, print );
    fs.watchFile( fileName, { interval: 500 }, function() {
        try {
            let text = fs.readFileSync( fileName, "utf8" );
            runSafely( function() { server.changeRules( text ); } );
        } catch ( e ) {
            print( "The rules in " + fileName + " are not valid, so nothing has changed. " + e.message );
        }
    } );
}

function startTraining( hostConfig, settings ) { // Plays many games with one training program, which reads from the output of this program and writes into its input //
    console.assert( hostConfig && settings, "Null argument found on function", hostConfig, settings );
    /* REMARK: the output is only for the numbers, so nothing else can be printed there. The format is described in ARCHITECTURE.md */
    function getNumber( name ) { // Gets an option that must be a positive number //
        let number = Number( hostConfig[ name ] );
        if ( !Number.isInteger( number ) || number < 1 || number > 65535 ) throw new Error( name + " must be a number between 1 and 65535" );
        return number;
    }
    function write( bytes ) { // Writes all the bytes //
        let position = 0;
        while ( position < bytes.length ) {
            try {
                position += fs.writeSync( process.stdout.fd, bytes, position );
            } catch ( e ) {
                if ( e.code !== "EAGAIN" ) throw e; /* the other program is still reading */
            }
        }
    }
    function read( length ) { // Reads the given number of bytes, or gets null if the other program has finished //
        let bytes = Buffer.alloc( length );
        let position = 0;
        while ( position < length ) {
            try {
                let count = fs.readSync( 0, bytes, position, length - position );
                if ( count === 0 ) return null;
                position += count;
            } catch ( e ) {
                if ( e.code === "EOF" ) return null;
                if ( e.code !== "EAGAIN" ) throw e; /* the other program is still thinking */
            }
        }
        return bytes;
    }
    console.assert = function() {}; // the checks of the arguments would take almost half of the time

    let rules = Rule.read( fs.readFileSync( hostConfig.rules, "utf8" ) );
    let batch = new GameBatch( settings, getNumber( "training" ), getNumber( "maxRounds" ), rules, new FolderArchive( hostConfig.recordings ) );
    try {
        write( Buffer.from( JSON.stringify( batch.getDescription() ) + "\n" ) );
        while ( true ) {
            let state = batch.getState();
            let unitsNumber = state.gameIndexes.length;
            write( Buffer.concat( [ new Uint32Array( [ unitsNumber ] ), state.unitCounts, state.gameIndexes, state.unitIndexes, state.playerIndexes, state.results, state.outcomes, state.observations ].map( function( numbers ) {
                return Buffer.from( numbers.buffer, numbers.byteOffset, numbers.byteLength );
            } ) ) );
            let actions = read( unitsNumber );
            if ( !actions ) return;
            batch.play( actions );
        }
    } catch ( e ) {
        if ( e.code !== "EPIPE" ) throw e; /* the other program has finished */
    }
}

function startServer( hostConfig, settings ) { // Accepts the players, until this program is closed //
    console.assert( hostConfig && settings, "Null argument found on function", hostConfig, settings );
    const input = readline.createInterface( { input: process.stdin, output: process.stdout, terminal: process.stdin.isTTY && process.stdout.isTTY } );
    const httpServer = http.createServer( handleRequest );

    function print( text, url ) { // Prints a line, without disturbing what the host is writing //
        if ( input.terminal ) {
            readline.cursorTo( process.stdout, 0 );
            readline.clearLine( process.stdout, 0 );
        }
        process.stdout.write( text + ( url ? "  " + url : "" ) + "\n" );
        if ( input.terminal ) input.prompt( true );
    }

    const server = new GameServer( settings, function( text ) {
        print( new Date().toLocaleTimeString() + "  " + text );
    }, new FolderArchive( hostConfig.recordings ) );
    if ( hostConfig.rules !== DEFAULT_RULES ) server.changeRules( fs.readFileSync( hostConfig.rules, "utf8" ) );
    watchRules( hostConfig.rules, server, print );

    setInterval( function() { server.checkLatePlayers(); }, 1000 );

    // Each player has its own WebSocket //
    httpServer.on( "upgrade", function( request, socket ) {
        let webSocket = ServerWebSocket.accept( request, socket );
        if ( !webSocket ) return;
        let connection = new RemoteConnection( webSocket );
        server.addConnection( connection );

        // Whatever a client sends, the games of the others must go on //
        let handleMessage = webSocket.onmessage;
        webSocket.onmessage = function( event ) {
            try {
                handleMessage( event );
            } catch ( e ) {
                print( "Disconnected a client: " + e.stack );
                webSocket.close( undefined, "The server could not understand your message" );
            }
        };
    } );

    httpServer.on( "error", function( error ) {
        console.error( error.code === "EADDRINUSE" ? "The port " + hostConfig.port + " is used by another program. Choose another one, such as port=8081" : error.message );
        process.exit( 1 );
    } );
    httpServer.listen( Number( hostConfig.port ), hostConfig.host, function() {
        let addresses = getAddresses( hostConfig.host, httpServer.address().port );
        let address = addresses[ addresses.length - 1 ];
        const terminal = new ServerTerminal( server, print, console.clear, function( pageName, gameId ) {
            return address + pageName + getSearch( { server: new URL( address ).host, gameId: gameId } );
        } );
        print( "The server is running at " + addresses.join( " and " ) );
        if ( hostConfig.host === "127.0.0.1" ) print( "Only this computer can reach it. Add host=0.0.0.0 to accept the others" );
        print( "Write \"help\" to see the list of the commands, or press Ctrl+C to stop the server" );
        input.on( "line", function( line ) {
            terminal.execute( line );
            if ( input.terminal ) input.prompt();
        } );
    } );

    function stop() { // Says goodbye to all the players //
        server.close();
        setTimeout( process.exit, 100 );
    }
    input.on( "SIGINT", stop );
    process.on( "SIGINT", stop );
    process.on( "SIGTERM", stop );
}

// PROGRAM //

try {
    const { hostConfig, settings } = readArguments( process.argv.slice( 2 ) );
    if ( hostConfig.training ) {
        startTraining( hostConfig, settings );
    } else {
        startServer( hostConfig, settings );
    }
} catch ( e ) {
    console.error( e.message );
    process.exit( 1 );
}
