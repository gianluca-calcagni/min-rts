#!/usr/bin/env node
"use strict";

// A server that anybody can reach through the network: people with a browser, trained AIs, and any other program. It can also play the games of a training program, without any network.
// It is the same server as the page server_cli.html, with the same options and the same commands, but it runs in Node.js. It needs no other package.
//
// Usage: node server_cli.js [<option>=<value> …]
//   node server_cli.js                                                  play from this computer, at http://localhost:8080
//   node server_cli.js host=0.0.0.0 port=80 players=Human,Human         accept the other computers too, and let two people play each other
//   node server_cli.js players=Human,External                           let a person play against a trained AI
//   node server_cli.js module=facing                                    play another version of the game. Its rules can be edited during the games
//   node server_cli.js training=32 players=External,External            play many games with one training program: see python/minrts/game_batch.py

const fs = require( "fs" );
const http = require( "http" );
const os = require( "os" );
const path = require( "path" );
const readline = require( "readline" );
const { ServerWebSocket } = require( "./src/server/webSocketServer.js" );
const { MODULES_FOLDER, loadScripts, loadGameModules, runSafely } = require( "./src/server/nodeScripts.js" );
const { GameModule, GameSettings, GameServer, GameBatch, ServerTerminal, RemoteConnection, getSearch } = loadScripts( [ "GameModule", "GameSettings", "GameServer", "GameBatch", "ServerTerminal", "RemoteConnection", "getSearch" ] );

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

class ModuleArchive { // Keeps each recording in the folder of its module, one file for each game //
    // INSTANCE PROPERTIES //
    #modulesFolder; // path of the folder of the modules
    #folder;        // path of the only folder to use, whatever the module is. It is empty if there is none

    // STATIC PROPERTIES //
    static FILE_PATTERN = /^minrts-([0-9a-f-]+)\.jsonl$/; // names of the files, containing the IDs of the games

    // CONSTRUCTOR //
    constructor( modulesFolder, folder = "" ) {
        console.assert( modulesFolder, "Null argument found on constructor", modulesFolder );
        this.#modulesFolder = modulesFolder;
        this.#folder = folder;
    }

    // METHODS //
    #getFolder( moduleName ) { // Gets the path of the folder with the recordings of a module //
        return this.#folder || path.join( this.#modulesFolder, moduleName, "recordings" );
    }
    #getFiles() { // Gets the paths of all the recordings. The games to watch that come with a module have another name, so they are not here //
        let folders = this.#folder ? [ this.#folder ] : fs.readdirSync( this.#modulesFolder ).map( this.#getFolder, this );
        return folders.filter( fs.existsSync ).flatMap( function( folder ) {
            return fs.readdirSync( folder ).filter( function( fileName ) {
                return ModuleArchive.FILE_PATTERN.test( fileName );
            } ).map( function( fileName ) { return path.join( folder, fileName ); } );
        } );
    }
    createRecorder( gameId, moduleName ) { // Starts a new recording //
        console.assert( gameId && moduleName, "Null argument found on method", this, gameId, moduleName );
        let folder = this.#getFolder( moduleName );
        fs.mkdirSync( folder, { recursive: true } );
        return new FileRecorder( path.join( folder, "minrts-" + gameId + ".jsonl" ) );
    }
    getRecordings() { // Gets the list of all the recordings, from the most recent: { gameId, time } //
        return this.#getFiles().map( function( fileName ) {
            let stats = fs.statSync( fileName );
            return { gameId: path.basename( fileName ).match( ModuleArchive.FILE_PATTERN )[ 1 ], time: stats.mtimeMs, size: stats.size };
        } ).filter( function( recording ) {
            return recording.size > 0; /* the server may have been stopped before the first round */
        } ).sort( function( a, b ) { return b.time - a.time; } );
    }
    read( gameId, onRead ) { // Gives the text of a recording to a function, or null if there is no such recording //
        console.assert( gameId && onRead, "Null argument found on method", this, gameId, onRead );
        /* Anybody can connect to the server and ask for anything, so the ID is never used as a part of a path */
        let foundName = this.#getFiles().find( function( fileName ) { return path.basename( fileName ) === "minrts-" + gameId + ".jsonl"; } );
        if ( !foundName ) {
            onRead( null );
            return;
        }
        fs.readFile( foundName, "utf8", function( error, text ) { onRead( error ? null : text ); } );
    }
}

// FUNCTIONS //

function readArguments( args ) { // Splits the arguments between those about this program and those about the games //
    console.assert( args, "Null argument found on function", args );
    let hostConfig = { port: "8080", host: "127.0.0.1", recordings: "", modules: MODULES_FOLDER, training: "", maxRounds: "200", positions: "", reward: "" };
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
    let modulePaths = loadGameModules( GameModule, hostConfig.modules );
    return { hostConfig, modulePaths, settings: new GameSettings().getCopyWith( settingTexts ) };
}

function handleRequest( modulesFolder, request, response ) { // Gives the files of the game to the browsers //
    console.assert( modulesFolder && request && response, "Null argument found on function", modulesFolder, request, response );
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
    let isValid = /^\/([\w-]+\.html|src\/(shared|client|server)\/[\w-]+\.js|styles\/[\w-]+\.css|assets\/fonts\/[\w-]+\.woff2|modules\/[\w-]+\.js|modules\/[\w-]+\/([\w-]+\.(html|css|js)|(images|recordings)\/[\w-]+\.(gif|png|jsonl)))$/.test( url.pathname ) && ( request.method === "GET" || request.method === "HEAD" );
    if ( /\/minrts-/i.test( url.pathname ) ) isValid = false; /* the games recorded by a server show everything, and they may still be in progress: whoever can watch them asks with a message */
    let fileName = url.pathname.startsWith( "/modules/" ) ? path.join( modulesFolder, url.pathname.slice( "/modules/".length ) ) : path.join( __dirname, url.pathname );
    fs.readFile( isValid ? fileName : __dirname, function( error, content ) {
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

function watchModule( modulePath, server, print ) { // Changes the rules of a server as soon as the file of a module changes, without interrupting the games //
    console.assert( modulePath && server && print, "Null argument found on function", modulePath, server, print );
    fs.watchFile( modulePath, { interval: 500 }, function() {
        try {
            GameModule.read( fs.readFileSync( modulePath, "utf8" ) );
            runSafely( function() { server.updateModules(); } );
        } catch ( e ) {
            print( "There is a mistake in " + modulePath + ", so nothing has changed. " + e.message );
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

    let positions = hostConfig.positions ? GameBatch.readPositions( fs.readFileSync( hostConfig.positions, "utf8" ) ) : [];
    let batch = new GameBatch( settings, getNumber( "training" ), getNumber( "maxRounds" ), new ModuleArchive( hostConfig.modules, hostConfig.recordings ), positions, hostConfig.reward );
    try {
        write( Buffer.from( JSON.stringify( batch.getDescription() ) + "\n" ) );
        while ( true ) {
            let state = batch.getState();
            let unitsNumber = state.gameIndexes.length;
            write( Buffer.concat( [ new Uint32Array( [ unitsNumber ] ), state.unitCounts, state.gameIndexes, state.unitIndexes, state.playerIndexes, state.results, state.outcomes, state.observations, state.rewards ].map( function( numbers ) {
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

function startServer( hostConfig, modulePaths, settings ) { // Accepts the players, until this program is closed //
    console.assert( hostConfig && modulePaths && settings, "Null argument found on function", hostConfig, modulePaths, settings );
    const input = readline.createInterface( { input: process.stdin, output: process.stdout, terminal: process.stdin.isTTY && process.stdout.isTTY } );
    const httpServer = http.createServer( handleRequest.bind( null, hostConfig.modules ) );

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
    }, new ModuleArchive( hostConfig.modules, hostConfig.recordings ) );
    modulePaths.forEach( function( modulePath ) { watchModule( modulePath, server, print ); } );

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
    const { hostConfig, modulePaths, settings } = readArguments( process.argv.slice( 2 ) );
    if ( hostConfig.training ) {
        startTraining( hostConfig, settings );
    } else {
        for ( let name of [ "positions", "reward" ] ) {
            if ( hostConfig[ name ] ) throw new Error( "The option " + name + " needs the option training" );
        }
        startServer( hostConfig, modulePaths, settings );
    }
} catch ( e ) {
    console.error( e.message );
    process.exit( 1 );
}
