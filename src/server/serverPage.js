"use strict";

// The page of the server (server_cli.html): it hosts the games of this browser for as long as its tab is open.
// A tab cannot be reached from the network: use "node server_cli.js" to host the games of other computers, or of other programs.

// CLASSES //

class TabArchive { // Keeps the recordings in the memory of this page. Each of them is also downloaded at the end of its game, because the memory is lost when the page is closed //
    // INSTANCE PROPERTIES //
    #recordings = {}; // map: gameId → { gameId, time, lines }

    // METHODS //
    createRecorder( gameId ) { // Starts a new recording //
        console.assert( gameId, "Null argument found on method", this, gameId );
        let archive = this;
        let recording = { gameId: gameId, time: Date.now(), lines: [] };
        this.#recordings[ gameId ] = recording;
        return {
            write: function( line ) { recording.lines.push( line ); },
            close: function() {
                recording.time = Date.now();
                archive.#download( recording );
            }
        };
    }
    getRecordings() { // Gets the list of all the recordings, from the most recent //
        return Object.values( this.#recordings ).sort( function( a, b ) { return b.time - a.time; } );
    }
    read( gameId, onRead ) { // Gives the text of a recording to a function, or null if there is no such recording //
        console.assert( gameId && onRead, "Null argument found on method", this, gameId, onRead );
        onRead( Object.hasOwn( this.#recordings, gameId ) ? this.#recordings[ gameId ].lines.join( "\n" ) : null );
    }
    #download( recording ) { // Saves a recording among the downloads of the browser //
        console.assert( recording, "Null argument found on method", this, recording );
        let url = URL.createObjectURL( new Blob( [ recording.lines.join( "\n" ) ], { type: "application/x-ndjson" } ) );
        let linkElement = document.createElement( "a" );
        linkElement.href = url;
        linkElement.download = "minrts-" + recording.gameId + ".jsonl";
        linkElement.click();
        URL.revokeObjectURL( url );
    }
}

class SettingsPanel { // The fields of all the options. Changing any of them is the same as writing the command "set" //
    // INSTANCE PROPERTIES //
    server;      // the GameServer that has these options
    #element;    // the element that contains the fields
    #execute;    // function that executes a command
    #module;     // the GameModule whose options are shown
    #fields = {}; // map: name of the option → list of the elements that show its value

    // CONSTRUCTOR //
    constructor( element, server, execute ) {
        console.assert( element && server && execute, "Null argument found on constructor", element, server, execute );
        this.#element = element;
        this.server = server;
        this.#execute = execute;
        this.refresh();
    }

    // METHODS //
    #createRows() { // Creates the rows of all the options, which depend on the module //
        this.#module = this.server.settings.module;
        this.#fields = {};
        this.#element.querySelectorAll( "fieldset" ).forEach( function( rowElement ) { rowElement.remove(); } );
        for ( let name in this.server.settings.options ) {
            this.#element.append( this.#createRow( name ) );
        }
    }
    #createRow( name ) { // Creates the label and the fields of an option //
        let panel = this;
        let option = this.server.settings.options[ name ];
        let rowElement = document.createElement( "fieldset" );
        let labelElement = document.createElement( "legend" );
        labelElement.textContent = name;
        rowElement.title = option.help;
        rowElement.append( labelElement );
        this.#fields[ name ] = this.#createFields( name, option );
        this.#fields[ name ].forEach( function( fieldElement ) {
            let isCheckbox = fieldElement.type === "checkbox";
            if ( isCheckbox && option.choices ) {
                let choiceElement = document.createElement( "label" );
                choiceElement.append( fieldElement, fieldElement.value );
                rowElement.append( choiceElement );
            } else {
                fieldElement.setAttribute( "aria-label", name );
                rowElement.append( fieldElement );
            }
            fieldElement.addEventListener( "change", function() {
                panel.#execute( ServerTerminal.Command.Set + " " + name + "=" + panel.#getText( name ) );
                panel.refresh( true ); // go back to the previous value, if the new one is not valid
            } );
        } );
        return rowElement;
    }
    #createFields( name, option ) { // Creates the elements that show the value of an option //
        console.assert( name && option, "Null argument found on method", this, name, option );
        function createSelect( choices ) {
            let selectElement = document.createElement( "select" );
            choices.forEach( function( choice ) { selectElement.add( new Option( choice || "—", choice ) ); } );
            return selectElement;
        }
        function createInput( type, value ) {
            let inputElement = document.createElement( "input" );
            inputElement.type = type;
            if ( value ) inputElement.value = value;
            return inputElement;
        }
        if ( name === "players" ) { /* the order matters, and the same type can be repeated */
            return [ createSelect( option.choices ), createSelect( [ "", ...option.choices ] ), createSelect( [ "", ...option.choices ] ) ];
        }
        switch ( option.kind ) {
            case GameSettings.Kind.Choice:
                return [ createSelect( option.choices ) ];
            case GameSettings.Kind.Choices:
                return option.choices.map( function( choice ) { return createInput( "checkbox", choice ); } );
            case GameSettings.Kind.Toggle:
                return [ createInput( "checkbox" ) ];
            case GameSettings.Kind.Number:
                let numberElement = createInput( "number" );
                numberElement.min = option.min;
                numberElement.max = option.max;
                return [ numberElement ];
            default: /*GameSettings.Kind.Names*/
                return [ createInput( "text" ) ];
        }
    }
    #getText( name ) { // Gets the value written in the fields of an option //
        console.assert( name, "Null argument found on method", this, name );
        let fields = this.#fields[ name ];
        if ( this.server.settings.options[ name ].kind === GameSettings.Kind.Toggle ) return String( fields[ 0 ].checked );
        return fields.filter( function( fieldElement ) {
            return fieldElement.type !== "checkbox" || fieldElement.checked;
        } ).map( function( fieldElement ) {
            return fieldElement.value;
        } ).filter( function( text ) { return text !== ""; } ).join( "," );
    }
    refresh( isForced = false ) { // Shows the current values. The field where the host is writing is left alone, unless this is forced //
        if ( this.#module !== this.server.settings.module ) this.#createRows();
        for ( let name in this.#fields ) {
            let settings = this.server.settings;
            let isToggle = settings.options[ name ].kind === GameSettings.Kind.Toggle;
            let values = settings.getList( name );
            this.#fields[ name ].forEach( function( fieldElement, index, fields ) {
                if ( fieldElement.type === "checkbox" ) {
                    fieldElement.checked = isToggle ? settings.isOn( name ) : values.includes( fieldElement.value );
                } else if ( isForced || fieldElement !== document.activeElement ) {
                    fieldElement.value = fields.length > 1 ? values[ index ] || "" : settings.get( name );
                }
            } );
        }
    }
}

class GamesPanel { // The table of all the games. Its buttons are the same as writing some commands //
    // INSTANCE PROPERTIES //
    server;     // the GameServer that hosts these games
    #element;   // the body of the table
    #execute;   // function that executes a command
    #rows = {}; // map: gameId → { rowElement, stateElement, playersElement, cheatElements, seatButtons }. The seat buttons are a list of { playerId, kickElement, replaceElement }

    // CONSTRUCTOR //
    constructor( element, server, execute ) {
        console.assert( element && server && execute, "Null argument found on constructor", element, server, execute );
        this.#element = element;
        this.server = server;
        this.#execute = execute;
    }

    // METHODS //
    refresh() { // Shows what is happening right now. The elements stay the same, so that they can be clicked at any time //
        for ( let gameId in this.#rows ) {
            if ( !this.server.games[ gameId ] ) {
                this.#rows[ gameId ].rowElement.remove();
                delete this.#rows[ gameId ];
            }
        }
        for ( let gameId in this.server.games ) {
            let game = this.server.games[ gameId ];
            if ( !this.#rows[ gameId ] ) this.#rows[ gameId ] = this.#createRow( gameId, game );
            let row = this.#rows[ gameId ];
            row.stateElement.textContent = "round " + game.controller.game.roundCounter + ", " + game.getState();
            row.playersElement.textContent = ServerTerminal.getPlayersLabel( game );
            row.seatButtons.forEach( function( buttons ) {
                let seat = game.seats.find( function( seat ) { return seat.playerId === buttons.playerId; } );
                buttons.kickElement.disabled = !seat || !seat.isTaken;
                buttons.replaceElement.disabled = !seat || game.controller.isOverForPlayer( buttons.playerId );
            } );
            for ( let cheat in row.cheatElements ) {
                row.cheatElements[ cheat ].checked = !!game.controller.game.cheats[ cheat ];
            }
        }
    }
    #createRow( gameId, game ) { // Creates the row of a game //
        let panel = this;
        let shortId = GameServer.getShortId( gameId );
        let rowElement = document.createElement( "tr" );
        this.#element.append( rowElement );

        function addCell( ...contents ) {
            let cellElement = document.createElement( "td" );
            cellElement.append( ...contents );
            rowElement.append( cellElement );
            return cellElement;
        }
        function createButton( label, title, command ) {
            let buttonElement = document.createElement( "input" );
            buttonElement.type = "button";
            buttonElement.value = label;
            buttonElement.title = title;
            buttonElement.addEventListener( "click", function() { panel.#execute( command ); } );
            return buttonElement;
        }

        // Link to the game //
        let linkElement = document.createElement( "a" );
        linkElement.href = getLocalURL( "index.html", gameId );
        linkElement.target = "_blank";
        linkElement.title = "Open this game in another tab";
        linkElement.textContent = shortId;
        addCell( linkElement );
        let stateElement = addCell();
        let playersElement = addCell();

        // Cheats //
        let cheatElements = {};
        addCell( ...Object.keys( Game.Cheat ).map( function( cheat ) {
            let labelElement = document.createElement( "label" );
            let checkboxElement = document.createElement( "input" );
            checkboxElement.type = "checkbox";
            checkboxElement.addEventListener( "change", function() {
                panel.#execute( [ ServerTerminal.Command.Cheat, shortId, cheat, checkboxElement.checked ? "on" : "off" ].join( " " ) );
            } );
            labelElement.append( checkboxElement, cheat );
            cheatElements[ cheat ] = checkboxElement;
            return labelElement;
        } ) );

        // Buttons. When there is only one seat, nobody else is waiting for it //
        let seatButtons = game.isForOnePlayer ? [] : game.seats.map( function( seat ) {
            return {
                playerId: seat.playerId,
                kickElement: createButton( "Kick " + seat.playerId, "Give the seat of this player to somebody else", [ ServerTerminal.Command.Kick, shortId, seat.playerId ].join( " " ) ),
                replaceElement: createButton( "Replace " + seat.playerId, "Let a computer player take the place of this player", [ ServerTerminal.Command.Replace, shortId, seat.playerId ].join( " " ) )
            };
        } );
        addCell( ...seatButtons.flatMap( function( buttons ) { return [ buttons.kickElement, buttons.replaceElement ]; } ), createButton( "End", "Erase this game", ServerTerminal.Command.End + " " + shortId ) );
        return { rowElement, stateElement, playersElement, cheatElements, seatButtons };
    }
}

class ModulesPanel { // The list of the modules, with what there is to know before opening one of them. Opening it is the same as writing the command "set module" //
    // INSTANCE PROPERTIES //
    server;    // the GameServer
    #element;  // the dialog
    #execute;  // function that executes a command

    // CONSTRUCTOR //
    constructor( element, server, execute ) {
        console.assert( element && server && execute, "Null argument found on constructor", element, server, execute );
        this.#element = element;
        this.server = server;
        this.#execute = execute;
    }

    // METHODS //
    open() { // Shows the list //
        let closeElement = document.createElement( "input" );
        closeElement.type = "button";
        closeElement.value = "Close";
        closeElement.addEventListener( "click", this.#element.close.bind( this.#element ) );
        this.#element.replaceChildren( ...GameModule.getNames().map( this.#createItem, this ), closeElement );
        this.#element.showModal();
    }
    #createItem( name ) { // Creates the description of a module //
        console.assert( name, "Null argument found on method", this, name );
        let panel = this;
        let itemElement = document.createElement( "article" );
        let titleElement = document.createElement( "h3" );
        let descriptionElement = document.createElement( "p" );
        itemElement.append( titleElement, descriptionElement );
        titleElement.textContent = name;
        let gameModule;
        try {
            gameModule = GameModule.get( name );
        } catch ( e ) {
            descriptionElement.textContent = e.message;
            return itemElement;
        }
        titleElement.textContent = gameModule.title;
        descriptionElement.textContent = gameModule.description;

        // Links to its pages //
        function createLink( text, url ) {
            let rowElement = document.createElement( "li" );
            let linkElement = document.createElement( "a" );
            linkElement.href = url;
            linkElement.target = "_blank";
            linkElement.textContent = text;
            rowElement.append( linkElement );
            return rowElement;
        }
        let linksElement = document.createElement( "ul" );
        if ( gameModule.instructions ) linksElement.append( createLink( "How to play", "modules/" + gameModule.instructions ) );
        linksElement.append( ...gameModule.recordings.map( function( recording ) {
            return createLink( "Watch: " + recording.title, "replay.html" + getSearch( { file: "modules/" + name + "/" + recording.file } ) );
        } ) );

        // Button that opens it //
        let isOpen = ( this.server.settings.module === gameModule );
        let buttonElement = document.createElement( "input" );
        buttonElement.type = "button";
        buttonElement.value = isOpen ? "Already open" : "Open";
        buttonElement.title = "Play the next games with this module";
        buttonElement.disabled = isOpen;
        buttonElement.addEventListener( "click", function() {
            panel.#execute( ServerTerminal.Command.Set + " module=" + name );
            panel.#element.close();
        } );
        itemElement.append( linksElement, buttonElement );
        return itemElement;
    }
}

// FUNCTIONS //

function loadScript( path ) { // Loads one more script. It gets a promise: false if there is no such file //
    console.assert( path, "Null argument found on function", path );
    return new Promise( function( resolve ) {
        let scriptElement = document.createElement( "script" );
        scriptElement.src = path;
        scriptElement.addEventListener( "load", function() { resolve( true ); } );
        scriptElement.addEventListener( "error", function() { resolve( false ); } );
        document.head.append( scriptElement );
    } );
}

function getLocalURL( pageName, gameId ) { // Gets the URL of a page that opens a game of this browser, either to play it or to watch it again //
    console.assert( pageName, "Null argument found on function", pageName );
    return pageName + getSearch( { server: LocalConnection.ADDRESS, gameId: gameId } );
}

/* WINDOW */

window.onload = function() {
    const outputElement        = document.getElementById( "outputElement" );
    const commandFormElement   = document.getElementById( "commandFormElement" );
    const commandElement       = document.getElementById( "commandElement" );
    const prepareButtonElement = document.getElementById( "prepareButtonElement" );
    const moduleButtonElement  = document.getElementById( "moduleButtonElement" );
    const reloadButtonElement  = document.getElementById( "reloadButtonElement" );
    const noGamesElement       = document.getElementById( "noGamesElement" );
    const recordingsElement    = document.getElementById( "recordingsElement" );

    function print( text, url ) { // Prints a line. If there is a URL, then the line is a link //
        let lineElement = document.createElement( url ? "a" : "div" );
        lineElement.textContent = text;
        if ( url ) {
            lineElement.href = url;
            lineElement.target = "_blank";
        }
        outputElement.append( lineElement );
        commandFormElement.parentElement.scrollTop = commandFormElement.parentElement.scrollHeight;
    }

    function getInitialSettings() { // Gets the options from the URL of this page //
        try {
            return new GameSettings().getCopyWith( Object.fromEntries( new URLSearchParams( window.location.search ) ) );
        } catch ( e ) {
            print( "The options in the address of this page are not valid, so they are ignored. " + e.message );
            return new GameSettings();
        }
    }

    function loadModules( search = "" ) { // Loads the file module.js of each module. It gets a promise //
        /* The argument is added to the URLs, so that the browser reads the files again */
        return Promise.all( moduleNames.map( function( name ) {
            return loadScript( "modules/" + name + "/module.js" + search ).then( function( isLoaded ) {
                if ( !isLoaded ) print( "There is no file modules/" + name + "/module.js, although modules/modules.js mentions it." );
            } );
        } ) );
    }

    function startServer() { // Accepts the players, until this page is closed //
        const server = new GameServer( getInitialSettings(), function( text ) {
            print( new Date().toLocaleTimeString() + "  " + text );
        }, new TabArchive() );
        const terminal = new ServerTerminal( server, print, function() { outputElement.replaceChildren(); }, getLocalURL );

        function execute( line ) { // Executes a command, either written by the host or coming from some button //
            print( "> " + line );
            terminal.execute( line );
            refresh();
        }

        const settingsPanel = new SettingsPanel( document.getElementById( "settingsElement" ), server, execute );
        const modulesPanel = new ModulesPanel( document.getElementById( "modulesElement" ), server, execute );
        const gamesPanel = new GamesPanel( document.getElementById( "gamesElement" ), server, execute );

        function refreshRecordings() { // Shows the links to the recorded games, if there are new ones //
            let recordings = server.getRecordings();
            if ( recordings.length === recordingsElement.getElementsByTagName( "a" ).length ) return;
            let titleElement = document.createElement( "h2" );
            titleElement.textContent = "Recorded games";
            recordingsElement.replaceChildren( titleElement, ...recordings.map( function( recording ) {
                let linkElement = document.createElement( "a" );
                linkElement.href = getLocalURL( "replay.html", recording.gameId );
                linkElement.target = "_blank";
                linkElement.title = "Watch this game again in another tab";
                linkElement.textContent = ServerTerminal.getRecordingLabel( recording );
                return linkElement;
            } ) );
            recordingsElement.hidden = false;
        }

        function refresh() { // Shows the current state of the server, and writes its options in the URL: this page can be refreshed, and added to the bookmarks //
            settingsPanel.refresh();
            gamesPanel.refresh();
            refreshRecordings();
            noGamesElement.hidden = Object.keys( server.games ).length > 0;
            let search = getSearch( server.settings.getChanges() );
            if ( search !== window.location.search ) {
                try {
                    window.history.replaceState( null, "", window.location.pathname + search );
                } catch ( e ) {
                    /* The browser does not allow it: the options will be lost when this page is closed */
                }
            }
        }

        new LocalListener( function( connection ) {
            server.addConnection( connection );
        } );
        refresh();
        setInterval( function() {
            server.checkLatePlayers();
            refresh();
        }, 500 );
        print( "The server is running. You can go back to the tab of the game." );
        print( "Keep this tab open: closing it erases all the games. Write \"help\" to see the list of the commands." );

        prepareButtonElement.addEventListener( "click", function() {
            execute( ServerTerminal.Command.New );
        } );
        moduleButtonElement.addEventListener( "click", function() {
            modulesPanel.open();
        } );
        reloadButtonElement.addEventListener( "click", function() {
            /* A page cannot see when a file changes, so the host must ask for it */
            loadModules( getSearch( { time: Date.now() } ) ).then( function() {
                server.updateModules();
                refresh();
                print( "The modules are up to date." );
            } ).catch( function( e ) {
                print( "Nothing has changed. " + e.message );
            } );
        } );
        document.getElementById( "settingsElement" ).addEventListener( "submit", function( event ) {
            event.preventDefault();
        } );
        commandFormElement.addEventListener( "submit", function( event ) {
            event.preventDefault();
            execute( commandElement.value );
            commandElement.value = "";
        } );
        window.addEventListener( "beforeunload", function( event ) {
            /* The browser asks for confirmation */
            if ( server.hasGamesInProgress() ) event.preventDefault();
        } );
        window.addEventListener( "pagehide", function() {
            server.close();
        } );
    }

    window.addEventListener( "error", function( event ) { /* such as a mistake in the file of a module */
        print( event.message + ( event.filename ? " (" + event.filename.split( "/" ).slice( -2 ).join( "/" ).split( "?" )[ 0 ] + ", line " + event.lineno + ")" : "" ) );
    } );

    // One server is enough for the whole browser. The lock is released when the tab is closed //
    function start() { // Loads the modules with their models, then it starts the server //
        return Promise.all( [ loadModules(), ...moduleNames.map( function( name ) { return loadScript( "modules/" + name + "/model.js" ); } ) ] ).then( startServer );
    }
    if ( !navigator.locks ) { /* it is available to local files and to secure pages only */
        start();
        return;
    }
    navigator.locks.request( "minrts-server", { ifAvailable: true }, function( lock ) {
        if ( lock ) {
            start();
            return new Promise( function() {} ); // keep the lock
        }
        [ commandElement, prepareButtonElement, moduleButtonElement, reloadButtonElement ].forEach( function( element ) { element.disabled = true; } );
        print( "The server is already running in another tab. You can close this one." );
    } );
}
