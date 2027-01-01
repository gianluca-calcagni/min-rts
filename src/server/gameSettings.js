"use strict";

// The options that the host of a server can decide.
// Loaded by the server only, wherever it runs. The same names are used by the terminal, by the URL of the server page, and by the arguments of "node server_cli.js".

// CLASSES //

class GameSettings { // A valid set of options. It never changes: use getCopyWith() to get a different one //
    // INSTANCE PROPERTIES //
    module;      // the GameModule of the games
    options;     // map: name → option. Those of the server come first, then those of the module
    #texts = {}; // map: name of the option → its value, always as a text

    // STATIC PROPERTIES //
    static MAX_PLAYERS = Object.freeze({ // map: shape → number of starting positions
        "Hexagon": 3,
        "Rhombus": 2,
        "Square":  2
    });
    static MAX_NAME_LENGTH = 30; // characters
    static Kind = Object.freeze({
        "Choice":  "Choice",  /* one of the given choices */
        "Choices": "Choices", /* any number of the given choices, separated by commas */
        "Toggle":  "Toggle",  /* either true or false */
        "Number":  "Number",  /* an integer. It can be missing if the default is empty */
        "Names":   "Names"    /* any text without commas, repeated and separated by commas */
    });
    static Option = Object.freeze({ /* the same for all the modules. The others are in each module */
        /* What each new game looks like */
        "module":        { kind: "Choice",  defaultText: GameModule.DEFAULT_NAME, get choices() { return GameModule.getNames(); }, help: "Which version of the game to play: its rules, its options, and its trained model" },
        "players":       { kind: "Choices", defaultText: "Human,Aggressive,Fugitive", choices: Object.keys( Gamer.Type ), help: "Who plays. Human and External are the players that connect to the server: people and other programs" },
        "names":         { kind: "Names",   defaultText: "",        help: "Names of the players, in the same order" },
        "shape":         { kind: "Choice",  defaultText: "Hexagon", choices: Object.keys( GameSettings.MAX_PLAYERS ), help: "Shape of the map. A hexagon has room for three players, the others for two" },
        "length":        { kind: "Number",  defaultText: "9",       min: 3, max: 24, help: "Length of each side of the map" },
        "dof":           { kind: "Choice",  defaultText: "Six",     choices: Object.keys( MapDegreesOfFreedom ), help: "Degrees of freedom: the fewer they are, the more holes there are" },
        "pattern":       { kind: "Choice",  defaultText: "Kaleido", choices: Object.keys( Game.Pattern ), help: "Where the neutral units are" },
        "carvings":      { kind: "Number",  defaultText: "1",       min: 1, max: 6, help: "How many times the pattern Kaleido carves some symmetric holes out of the map. The more they are, the more corridors there are" },
        "unknownHoles":  { kind: "Toggle",  defaultText: "true",    help: "The holes are unknown until somebody sees them" },
        "mirroredViews": { kind: "Toggle",  defaultText: "false",   help: "Each player has a 50% chance to see the map mirrored" },
        "seed":          { kind: "Number",  defaultText: "",        min: 0, max: 0x7FFFFFFF, help: "Start of the random numbers: the same seed always gives the same map. Empty means random" },
        "speed":         { kind: "Number",  defaultText: "",        min: 0, max: 3600000, help: "Milliseconds between two rounds, 0 means as fast as possible. Empty means that the players start on pause" },
        "cheats":        { kind: "Choices", defaultText: "",        choices: Object.keys( Game.Cheat ), help: "Cheats for all the players that connect to the server. They can also be changed during a game" },
        "record":        { kind: "Toggle",  defaultText: "false",   help: "The server records the whole game into a file, so that it can be watched again" },
        /* How the server works */
        "customGames":   { kind: "Toggle",  defaultText: "false",   isForServer: true, help: "Whoever connects can start games with its own options" },
        "maxWait":       { kind: "Number",  defaultText: "",        isForServer: true, min: 1, max: 1440, help: "Minutes that a player can keep the others waiting, before a computer player takes its place. Empty means forever" },
        "substitute":    { kind: "Choice",  defaultText: "Aggressive", isForServer: true, choices: Object.keys( Bot.Type ), help: "Computer player that takes the place of whoever resigns, or keeps the others waiting for too long" },
        "keepHours":     { kind: "Number",  defaultText: "24",      isForServer: true, min: 1, max: 8760, help: "Hours before erasing a game that nobody is playing" }
    });

    // CONSTRUCTOR //
    constructor( moduleName = GameModule.DEFAULT_NAME ) { // If the module is not valid, it throws an error //
        this.module = GameModule.get( moduleName );
        this.options = { ...GameSettings.Option, ...this.module.options };
        for ( let name in this.options ) {
            this.#texts[ name ] = this.options[ name ].defaultText;
        }
        this.#texts.module = moduleName;
    }

    // FUNCTIONS //
    static getValidName( text ) { // Gets a clean name for a player, without invisible characters. It may be empty //
        return typeof text === "string" ? [ ...text.replace( /\p{C}/gu, "" ).trim() ].slice( 0, GameSettings.MAX_NAME_LENGTH ).join( "" ) : "";
    }
    static getDefaultName( index ) { // Gets the name of a player that does not have any, given its position in the list of the players //
        console.assert( Number.isInteger(index), "Invalid argument found on function", index );
        return "Player " + ( index + 1 );
    }
    static parse( line ) { // Reads some options written as "name=value name=value". A value can contain spaces //
        console.assert( typeof line === "string", "Invalid argument found on function", line );
        let nameToText = {};
        line.trim().split( /\s+(?=\w+=)/ ).forEach( function( assignment ) {
            let index = assignment.indexOf( "=" );
            if ( index < 1 ) throw new Error( "Write each option as name=value" );
            nameToText[ assignment.slice( 0, index ) ] = assignment.slice( index + 1 );
        } );
        return nameToText;
    }

    // METHODS //
    getName( text ) { // Gets the exact name of an option, whatever the case of its letters is //
        console.assert( typeof text === "string", "Invalid argument found on method", text );
        let name = Object.keys( this.options ).find( function( name ) { return name.toLowerCase() === String( text ).toLowerCase(); } );
        if ( !name ) throw new Error( "There is no option called \"" + text + "\"" );
        return name;
    }
    getValidText( name, text ) { // Gets a clean value for some option. An empty text stands for the default value //
        console.assert( name, "Null argument found on method", name );
        let option = this.options[ name ];
        text = String( text ).trim();
        if ( text === "" ) return option.defaultText;

        function getChoice( choices, text ) {
            let choice = choices.find( function( choice ) { return choice.toLowerCase() === text.trim().toLowerCase(); } );
            if ( !choice ) throw new Error( "\"" + text.trim() + "\" is not valid for " + name + ". Choose from: " + choices.join( ", " ) );
            return choice;
        }

        switch ( option.kind ) {
            case GameSettings.Kind.Choice:
                return getChoice( option.choices, text );
            case GameSettings.Kind.Choices:
                return text.split( "," ).map( function( item ) { return getChoice( option.choices, item ); } ).join( "," );
            case GameSettings.Kind.Toggle:
                return getChoice( [ "true", "false" ], text );
            case GameSettings.Kind.Number:
                let number = Number( text );
                if ( !Number.isInteger( number ) || number < option.min || number > option.max ) {
                    throw new Error( name + " must be a number between " + option.min + " and " + option.max );
                }
                return String( number );
            default: /*GameSettings.Kind.Names*/
                return text.split( "," ).map( function( item ) { return GameSettings.getValidName( item ); } ).join( "," );
        }
    }
    get( name ) { // Gets the value of an option, as a text //
        console.assert( Object.hasOwn( this.options, name ), "Unknown option", name );
        return this.#texts[ name ];
    }
    getList( name ) { // Gets the values of an option that may have many of them //
        console.assert( name, "Null argument found on method", this, name );
        return this.#texts[ name ] === "" ? [] : this.#texts[ name ].split( "," );
    }
    isOn( name ) { // Checks if an option is true //
        console.assert( name, "Null argument found on method", this, name );
        return this.#texts[ name ] === "true";
    }
    getNumber( name ) { // Gets the value of an option as a number, or null if it is empty //
        console.assert( name, "Null argument found on method", this, name );
        return this.#texts[ name ] === "" ? null : Number( this.#texts[ name ] );
    }
    getCopyWith( nameToText, areServerOptionsAllowed = true ) { // Gets a copy of these settings with some different options, or throws an error that explains what is wrong //
        console.assert( nameToText, "Null argument found on method", this, nameToText );
        let moduleKey = Object.keys( nameToText ).find( function( key ) { return key.toLowerCase() === "module"; } );
        let copy = new GameSettings( moduleKey ? this.getValidText( "module", nameToText[ moduleKey ] ) : this.module.name );
        for ( let name in this.#texts ) {
            if ( name === "module" || !Object.hasOwn( copy.options, name ) ) continue;
            try {
                copy.#texts[ name ] = copy.getValidText( name, this.#texts[ name ] );
            } catch ( e ) {
                /* Another module may give a different meaning to the same option, which goes back to its default */
            }
        }
        for ( let key in nameToText ) {
            let name = copy.getName( key );
            if ( copy.options[ name ].isForServer && !areServerOptionsAllowed ) throw new Error( name + " is about the whole server, not about a single game" );
            copy.#texts[ name ] = copy.getValidText( name, nameToText[ key ] );
        }

        // Check that the players can actually play //
        let playerTypes = copy.getList( "players" );
        let maxPlayers = GameSettings.MAX_PLAYERS[ copy.get( "shape" ) ];
        if ( playerTypes.length > maxPlayers ) throw new Error( "The shape " + copy.get( "shape" ) + " has room for " + maxPlayers + " players only" );
        if ( !playerTypes.some( Gamer.isRemoteType ) ) throw new Error( "At least one player must be either Human or External" );
        return copy;
    }
    getChanges() { // Gets a map from name to value, only for the options that are different from the default //
        let changes = {};
        for ( let name in this.#texts ) {
            if ( this.#texts[ name ] !== this.options[ name ].defaultText ) changes[ name ] = this.#texts[ name ];
        }
        return changes;
    }
    getGameConfig() { // Gets what is needed to start a game with these options //
        let names = this.getList( "names" );
        let cheats = {};
        this.getList( "cheats" ).forEach( function( cheat ) { cheats[ cheat ] = true; } );
        let seed = this.getNumber( "seed" );
        return {
            players: this.getList( "players" ).map( function( type, index ) {
                return { name: names[ index ] || GameSettings.getDefaultName( index ), type: type };
            } ),
            mapConfig: {
                length: this.getNumber( "length" ),
                shape: this.get( "shape" ),
                degreesOfFreedom: MapDegreesOfFreedom[ this.get( "dof" ) ]
            },
            resourcePattern: this.get( "pattern" ),
            carvings: this.getNumber( "carvings" ),
            unknownHoles: this.isOn( "unknownHoles" ),
            module: this.module,
            tuning: this.module.getTuning( this.get.bind( this ) ),
            mirroredViews: this.isOn( "mirroredViews" ),
            seed: seed === null ? Math.floor( Math.random() * 0x7FFFFFFF ) : seed,
            speed: this.getNumber( "speed" ),
            cheats: cheats
        };
    }
}
