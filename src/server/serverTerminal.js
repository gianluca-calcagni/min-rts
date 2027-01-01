"use strict";

// The commands that the host can give to a server.
// Loaded by the server only, either in its page (server_cli.html) or in Node.js (server_cli.js). The buttons of the page give the same commands.

// CLASSES //

class ServerTerminal { // The command line of a server //
    // INSTANCE PROPERTIES //
    server;      // the GameServer controlled by this terminal
    #print;      // function that prints a line. If a URL is given too, then the line is a link
    #clear;      // function that clears the screen
    #getURL;     // function that receives the name of a page and the ID of a game, and returns the URL that opens that game

    // STATIC PROPERTIES //
    static Command = Object.freeze({
        "Settings":   "settings",
        "Set":        "set",
        "New":        "new",
        "Games":      "games",
        "Cheat":      "cheat",
        "Kick":       "kick",
        "Replace":    "replace",
        "End":        "end",
        "Recordings": "recordings",
        "Clear":      "clear",
        "Help":       "help"
    });
    static MAX_RECORDINGS = 20; // number of recordings to be listed
    static HELP = Object.freeze([
        "settings                    show the options of the next games",
        "set <option>=<value> …      change some of them. Without a value, an option goes back to its default",
        "new [<option>=<value> …]    prepare a game, even with different options. The next players will join it",
        "games                       list the games",
        "cheat <id> <cheat> on|off   turn a cheat on or off during a game: " + Object.keys( Game.Cheat ).join( ", " ),
        "kick <id> <player>          give the seat of a player to somebody else",
        "replace <id> <player>       let a computer player take the place of a player, until the end of the game",
        "end <id>                    erase a game. If it was recorded, its recording stays",
        "recordings                  list the latest recorded games, to watch them again",
        "clear                       clear the screen",
        "help                        show this list",
        "The first characters of an <id> are enough"
    ]);

    // CONSTRUCTOR //
    constructor( server, print, clear, getURL ) {
        console.assert( server && print && clear && getURL, "Null argument found on constructor", server, print, clear, getURL );
        this.server = server;
        this.#print = print;
        this.#clear = clear;
        this.#getURL = getURL;
    }

    // FUNCTIONS //
    static getGameLabel( game ) { // Describes a game in one line //
        console.assert( game, "Null argument found on function", game );
        return GameServer.getShortId( game.controller.gameId ) + "  round " + game.controller.game.roundCounter + "  " + game.getState() + "  " + ServerTerminal.getPlayersLabel( game );
    }
    static getRecordingLabel( recording ) { // Describes a recording in one line //
        console.assert( recording, "Null argument found on function", recording );
        return GameServer.getShortId( recording.gameId ) + "  " + new Date( recording.time ).toLocaleString();
    }
    static getPlayersLabel( game ) { // Describes the players of a game. The computer players are always there //
        console.assert( game, "Null argument found on function", game );
        let controller = game.controller;
        return Object.values( controller.game.players ).filter( function( gamer ) {
            return gamer.faction !== Faction.Neutral;
        } ).map( function( gamer, index ) {
            let seat = game.seats.find( function( seat ) { return seat.playerId === gamer.id; } );
            let name = gamer.name === GameSettings.getDefaultName( index ) ? "" : " \"" + gamer.name + "\"";
            let absence = !seat || seat.client ? "" : seat.isTaken ? " (left)" : " (free seat)";
            return gamer.id + " " + gamer.type + name + absence;
        } ).join( ", " );
    }

    // METHODS //
    execute( line ) { // Executes a command. If something is wrong, then the reason is printed //
        console.assert( typeof line === "string", "Invalid argument found on method", this, line );
        let words = line.trim().split( /\s+/ );
        let argument = line.trim().slice( words[ 0 ].length ).trim();
        try {
            switch ( words[ 0 ].toLowerCase() ) {
                case "":
                    break;
                case ServerTerminal.Command.Settings:
                    this.printSettings();
                    break;
                case ServerTerminal.Command.Set:
                    this.changeSettings( GameSettings.parse( argument ) );
                    break;
                case ServerTerminal.Command.New:
                    let game = this.server.startGame( this.server.settings.getCopyWith( argument ? GameSettings.parse( argument ) : {}, false ) );
                    this.printGame( game );
                    break;
                case ServerTerminal.Command.Games:
                    this.printGames();
                    break;
                case ServerTerminal.Command.Cheat:
                    this.setCheat( this.findGame( words[ 1 ] ), words[ 2 ], words[ 3 ] );
                    break;
                case ServerTerminal.Command.Kick:
                    this.server.kick( this.findGame( words[ 1 ] ).controller.gameId, words[ 2 ] );
                    break;
                case ServerTerminal.Command.Replace:
                    this.server.replacePlayer( this.findGame( words[ 1 ] ).controller.gameId, words[ 2 ], "The server has given your place to a computer player" );
                    break;
                case ServerTerminal.Command.End:
                    this.server.endGame( this.findGame( words[ 1 ] ).controller.gameId );
                    break;
                case ServerTerminal.Command.Recordings:
                    this.printRecordings();
                    break;
                case ServerTerminal.Command.Clear:
                    this.#clear();
                    break;
                case ServerTerminal.Command.Help:
                    ServerTerminal.HELP.forEach( function( text ) { this.#print( text ); }, this );
                    break;
                default:
                    throw new Error( "Unknown command. Write \"help\" to see the list of the commands" );
            }
        } catch ( e ) {
            this.#print( e.message );
        }
    }
    findGame( prefix ) { // Gets the only game whose ID starts in the given way //
        let games = Object.values( this.server.games ).filter( function( game ) { return prefix && game.controller.gameId.startsWith( prefix ); } );
        if ( games.length === 0 ) throw new Error( "There is no such game" );
        if ( games.length > 1 ) throw new Error( "There are many games like that: write more characters" );
        return games[ 0 ];
    }
    setCheat( game, cheatText, stateText ) { // Turns a cheat on or off during a game //
        let cheat = this.server.settings.getValidText( "cheats", cheatText || "" );
        if ( !Game.Cheat[ cheat ] || !["on","off"].includes( stateText ) ) throw new Error( "Write: cheat <id> <cheat> on|off" );
        game.controller.setCheat( cheat, stateText === "on" );
    }
    changeSettings( nameToText ) { // Changes some options of the server //
        console.assert( nameToText, "Null argument found on method", this, nameToText );
        let settings = this.server.settings.getCopyWith( nameToText );
        this.server.settings = settings;
        for ( let key in nameToText ) {
            let name = settings.getName( key );
            this.#print( ( settings.options[ name ].isForServer ? "From now on: " : "For the next games: " ) + name + "=" + settings.get( name ) );
        }
    }
    printSettings() { // Prints all the options with their values //
        for ( let name in this.server.settings.options ) {
            let option = this.server.settings.options[ name ];
            this.#print( ( name + "=" + this.server.settings.get( name ) ).padEnd( 36 ) + " " + option.help + ( option.choices ? ". Choose from: " + option.choices.join( ", " ) : "" ) );
        }
    }
    printGames() { // Prints the list of the games //
        let games = Object.values( this.server.games );
        if ( games.length === 0 ) this.#print( "There are no games" );
        games.forEach( this.printGame, this );
    }
    printGame( game ) { // Prints one game, together with the link to join it //
        console.assert( game, "Null argument found on method", this, game );
        this.#print( ServerTerminal.getGameLabel( game ), this.#getURL( "index.html", game.controller.gameId ) );
    }
    printRecordings() { // Prints the latest recordings, together with the links to watch them //
        let recordings = this.server.getRecordings();
        if ( recordings.length === 0 ) this.#print( "There are no recorded games. To record the next ones, write: set record=true" );
        recordings.slice( 0, ServerTerminal.MAX_RECORDINGS ).forEach( function( recording ) {
            this.#print( ServerTerminal.getRecordingLabel( recording ), this.#getURL( "replay.html", recording.gameId ) );
        }, this );
    }
}
