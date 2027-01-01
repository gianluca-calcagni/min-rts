"use strict";

// The modules: each one is a version of the game, with its own rules, options, looks, instructions, rewards and trained model. Its files are in a folder of modules/, and they are described in docs/MODULES.md.
// Loaded by the server only, wherever it runs. This file must be loaded after domain.js and roundReview.js.

// CLASSES //

class GameModule { // A valid module, ready to be played. It never changes: when its file is edited, another one takes its place //
    // INSTANCE PROPERTIES //
    name;           // name of its folder
    base;           // the GameModule that it starts from, or null if it starts from nothing
    title;          // name of this version of the game, for people
    description;    // what makes it different, in one line
    version;        // number of its version. It grows when the old results cannot be compared with the new ones
    options;        // map: name → option of the rules, in the same format as GameSettings.Option
    unitProperties; // map: name → what the units have in this module: { values, isDirection }
    playerProperties; // map: name → what the players have in this module, always a number: { title, initial, levels }
    rules;          // list of the Rule that resolve each round, and of the Sight of the units
    canStep;        // function that receives a unit and an adjacent cell, and tells if the unit could go there at once
    getOrdersLimit; // function that receives a player, and tells how many of its units can do something else than holding in the next round
    tactics;        // map: name → function that recognises a tactic when a unit is captured. See TacticFinder
    rewards;        // map: name → function that tells how much a unit has earned in a round, during a training: it receives the unit and a RoundReview
    defaultReward;  // name of the reward of whoever does not choose any, or null
    styles;         // list of the paths of its stylesheets, from the folder modules/
    instructions;   // path of the page that explains how to play, from the folder modules/
    recordings;     // list of the games to watch: { file, title }. The files are in the folder of this module
    fingerprint;    // short text that identifies its rules: if its code is different, then the text is different too

    // STATIC PROPERTIES //
    static DEFAULT_NAME = "standard"; // the module of whoever does not choose any
    static NAME_PATTERN = /^[\w-]+$/; // the names are also parts of URLs
    static #createDefinitions = {}; // map: name → function that gets the definition of a module
    static #layersOfModels = {};    // map: name → layers of its trained model, for NeuralNetwork
    static #modules = {};           // map: name → GameModule. Each one is created and checked the first time that somebody needs it

    // CONSTRUCTOR //
    constructor( name, definition, base, source ) { // The definition is described in docs/MODULES.md //
        console.assert( name && definition && typeof source === "string", "Null argument found on constructor", name, definition, source );
        this.name = name;
        this.base = base;
        this.title = definition.title || name;
        this.description = definition.description || "";
        this.version = definition.version || 1;
        this.options = { ...base?.options, ...definition.options };
        this.unitProperties = { ...base?.unitProperties, ...definition.unitProperties };
        this.playerProperties = { ...base?.playerProperties, ...definition.playerProperties };
        this.canStep = definition.canStep || base?.canStep || function() { return true; };
        this.getOrdersLimit = definition.getOrdersLimit || base?.getOrdersLimit || function() { return Infinity; };
        this.tactics = { ...base?.tactics, ...definition.tactics };
        this.rewards = { ...base?.rewards, ...definition.rewards };
        this.defaultReward = definition.defaultReward || base?.defaultReward || null;
        this.styles = [ ...( base?.styles || [] ), ...( definition.style ? [ name + "/" + definition.style ] : [] ) ];
        this.instructions = definition.instructions ? name + "/" + definition.instructions : base?.instructions || null;
        this.recordings = definition.recordings || [];
        this.fingerprint = GameModule.#getFingerprint( ( base?.fingerprint || "" ) + source );

        // The rules can come from the base //
        let baseRules = base?.rules || [];
        this.rules = definition.getRules ? definition.getRules( baseRules ) : baseRules;
        if ( !Array.isArray( this.rules ) || !this.rules.some( function( rule ) { return rule instanceof Rule; } ) || !this.rules.every( function( rule ) { return rule instanceof Rule || rule instanceof Sight; } ) ) throw new Error( "The rules must be a list of Rule and Sight" );
        if ( this.rules.filter( function( rule ) { return rule instanceof Sight; } ).length !== 1 ) throw new Error( "The rules must contain exactly one Sight" );
        for ( let name in this.playerProperties ) {
            let { title, initial, levels } = this.playerProperties[ name ];
            if ( !title || !Number.isFinite( initial ) || !Array.isArray( levels ) || !levels.every( Number.isFinite ) ) throw new Error( "The property " + name + " of the players must have a title, an initial value and a list of levels" );
        }
        if ( ( this.defaultReward !== null || Object.keys( this.rewards ).length > 0 ) && !Object.hasOwn( this.rewards, this.defaultReward ) ) throw new Error( "The default reward must be one of the rewards" );
    }

    // FUNCTIONS //
    static define( name, createDefinition ) { // Adds a module, or replaces it. Each file module.js calls this function //
        console.assert( name && typeof createDefinition === "function", "Invalid argument found on function", name, createDefinition );
        if ( !GameModule.NAME_PATTERN.test( name ) ) throw new Error( "The name of a module can contain only letters, numbers, - and _" );
        GameModule.#createDefinitions[ name ] = createDefinition;
    }
    static setModel( name, layers ) { // Adds the trained model of a module. Each file model.js calls this function //
        console.assert( name && layers, "Null argument found on function", name, layers );
        GameModule.#layersOfModels[ name ] = Object.freeze( layers );
    }
    static read( text ) { // Executes the text of a file module.js or model.js, for the programs that cannot load a script as a page does //
        console.assert( typeof text === "string", "Invalid argument found on function", text );
        /* These are all the names that a module can use */
        let scope = { GameModule, Rule, Sight, Intent, Step, orderedDirValues, rotateDirection, mathMod };
        new Function( ...Object.keys( scope ), text )( ...Object.values( scope ) );
    }
    static getNames() { // Gets the names of all the modules //
        return Object.keys( GameModule.#createDefinitions );
    }
    static get( name = GameModule.DEFAULT_NAME ) { // Gets a module, or throws an error that explains why it is not valid //
        return GameModule.#modules[ name ] || GameModule.#create( name, GameModule.#modules );
    }
    static update() { // Creates again the modules already in use, after some of them have been defined again. If any of them is not valid, it throws an error and nothing changes //
        let modules = {};
        for ( let name in GameModule.#modules ) {
            if ( !modules[ name ] ) GameModule.#create( name, modules );
        }
        for ( let name in modules ) { /* those that are still the same stay in place */
            if ( modules[ name ].fingerprint === GameModule.#modules[ name ]?.fingerprint ) modules[ name ] = GameModule.#modules[ name ];
        }
        GameModule.#modules = modules;
    }
    static #create( name, modules ) { // Creates a module, together with those it starts from, and adds them all to a map //
        console.assert( name && modules, "Null argument found on function", name, modules );
        if ( !Object.hasOwn( GameModule.#createDefinitions, name ) ) throw new Error( "There is no module called \"" + name + "\". Choose from: " + GameModule.getNames().join( ", " ) );
        let definition = GameModule.#createDefinitions[ name ]();
        let base = definition.base ? modules[ definition.base ] || GameModule.#create( definition.base, modules ) : null;
        let gameModule = new GameModule( name, definition, base, String( GameModule.#createDefinitions[ name ] ) );
        try {
            gameModule.#check();
        } catch ( e ) {
            throw new Error( "The module \"" + name + "\" is not valid. " + e.message );
        }
        modules[ name ] = gameModule;
        return gameModule;
    }
    static #getFingerprint( text ) { // Gets a short text that depends on another one //
        console.assert( typeof text === "string", "Invalid argument found on function", text );
        /* This is the algorithm FNV-1a, with 32 bits */
        let hash = 0x811C9DC5;
        for ( let character of text ) {
            hash = Math.imul( hash ^ character.codePointAt( 0 ), 0x01000193 );
        }
        return ( hash >>> 0 ).toString( 16 ).padStart( 8, "0" );
    }

    // METHODS //
    #check() { // Plays a few small games with random orders and different options. If the rules leave something undecided, it throws an error //
        for ( let seed = 1; seed <= 6; ++seed ) {
            // The first game has the default options, then their values change at different speeds //
            let tuning = {}, divisor = 1;
            for ( let name in this.options ) {
                let values = this.#getValues( name );
                tuning[ name ] = values[ Math.floor( ( seed - 1 )/divisor ) % values.length ];
                divisor *= Math.min( values.length, 2 );
            }

            let gamers = [ "P1", "P2", "P3" ].map( function( name ) { return new Gamer( name, Gamer.Type.Passive ); } );
            let game = new Game( gamers, new Map( 4 ), Game.Pattern.Uniform, seed, this, 1, tuning );
            let review = new RoundReview( game );
            game.playNextRound();
            for ( let i = 0; i < 40; ++i ) {
                for ( let unitId in game.units ) {
                    let cells = [ game.units[ unitId ].currentCell, ...game.units[ unitId ].getSelectableCells() ];
                    game.units[ unitId ].setTargetIntent( cells[ Math.floor( game.rng.next()*cells.length ) ] );
                }
                review.start();
                game.playNextRound();
                review.complete();
                for ( let unitId in game.lastRound.intents ) {
                    if ( game.lastRound.intents[ unitId ].denyReason === Intent.DenyReason.UnforeseenConsequences ) throw new Error( "The rules leave some intents undecided" );
                }
                for ( let unitId in game.units ) {
                    for ( let name in this.unitProperties ) this.checkProperty( name, game.units[ unitId ].properties[ name ] );
                }
                for ( let playerId in game.players ) {
                    for ( let name in this.playerProperties ) this.checkPlayerProperty( name, game.players[ playerId ].properties[ name ] );
                }
                for ( let name in this.rewards ) {
                    for ( let unitId in game.units ) {
                        if ( review.getOwner( game.units[ unitId ] ).faction !== Faction.Neutral ) this.getReward( name, game.units[ unitId ], review );
                    }
                }
            }
        }
    }
    #getValues( name ) { // Gets the possible values of an option of the rules, starting from the default one //
        console.assert( this.options[ name ], "Unknown option", this, name );
        let option = this.options[ name ];
        let texts = option.choices || ( option.kind === "Toggle" ? [ "true", "false" ] : [ String( option.min ), String( option.max ) ] );
        return [ ...new Set( [ option.defaultText, ...texts ] ) ].map( GameModule.getTypedValue );
    }
    static getTypedValue( text ) { // Gets the value of an option of the rules from its text: true, false, or a number, whenever it looks like one of them //
        console.assert( typeof text === "string", "Invalid argument found on function", text );
        if ( text === "true" || text === "false" ) return text === "true";
        return text === "" || isNaN( text ) ? text : Number( text );
    }
    getTuning( getText ) { // Gets a map from the name of each option of the rules to its value. The argument is a function that gets the text of an option. Without it, they are the default ones //
        let options = this.options;
        return Object.fromEntries( Object.keys( options ).map( function( name ) { return [ name, GameModule.getTypedValue( getText ? getText( name ) : options[ name ].defaultText ) ]; } ) );
    }
    checkProperty( name, value ) { // Throws an error if a unit cannot have such a property. A property without value is null //
        if ( !Object.hasOwn( this.unitProperties, name ) ) throw new Error( "The units have no property called " + name );
        if ( value !== null && !this.unitProperties[ name ].values.includes( value ) ) throw new Error( "The property " + name + " cannot be " + value );
    }
    checkPlayerProperty( name, value ) { // Throws an error if a player cannot have such a property //
        if ( !Object.hasOwn( this.playerProperties, name ) ) throw new Error( "The players have no property called " + name );
        if ( !Number.isFinite( value ) ) throw new Error( "The property " + name + " must be a number, not " + value );
    }
    getReward( name, unit, review ) { // Gets how much a unit has earned in the round under review, or throws an error if it is not a number //
        console.assert( Object.hasOwn( this.rewards, name ) && unit && review, "Invalid argument found on method", this, name, unit, review );
        let reward = this.rewards[ name ]( unit, review );
        if ( !Number.isFinite( reward ) ) throw new Error( "The reward " + name + " must be a number, not " + reward );
        return reward;
    }
    getLayersOfModel() { // Gets the trained model of this module, or the one of its base //
        let layers = GameModule.#layersOfModels[ this.name ] || this.base?.getLayersOfModel();
        if ( !layers ) throw new Error( "The module " + this.name + " has no trained model" );
        return layers;
    }
    getDescription() { // Gets what whoever is not the server must know about this module. The players receive it, and the recordings contain it //
        return {
            name: this.name,
            version: this.version,
            title: this.title,
            styles: this.styles,
            instructions: this.instructions,
            unitProperties: this.unitProperties,
            playerProperties: this.playerProperties
        };
    }
}
