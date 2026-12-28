"use strict";

// How a client and a server talk to each other, wherever they are.
// Shared: loaded by the game (index.html), by the replay viewer (replay.html), and by the server, either in its page (server_cli.html) or in Node.js (server_cli.js).
// All the connections work in the same way: send(), close(), onMessage, and onClose.

class LocalConnection { // One end of a conversation between two tabs of the same browser //
    /* REMARK: a tab cannot be contacted through the network, but the tabs of the same site can use the same BroadcastChannel.
    Each conversation has its own channel. The first contact happens in the lobby, a channel known by everybody */

    // INSTANCE PROPERTIES //
    onMessage = null; // function that receives each message from the other end
    onClose = null;   // function that receives the reason why the other end has closed the conversation
    #channel;         // BroadcastChannel dedicated to this conversation

    // STATIC PROPERTIES //
    static ADDRESS = "local"; // address that stands for the server of this browser
    static LOBBY = "minrts-lobby"; // name of the channel used for the first contact
    static Signal = Object.freeze({
        "Knock":         "Knock",         /* lobby: a client asks for a conversation */
        "ServerStarted": "ServerStarted", /* lobby: a server is ready, so the clients that are waiting can knock again */
        "Opened":        "Opened",        /* conversation: the server has accepted it */
        "Message":       "Message",       /* conversation: some message of the game */
        "Closed":        "Closed"         /* conversation: the other end has left */
    });

    // CONSTRUCTOR //
    constructor( connectionId, onOpen ) {
        console.assert( connectionId, "Null argument found on constructor", connectionId );
        let connection = this;
        this.#channel = new BroadcastChannel( connectionId );
        this.#channel.onmessage = function( event ) {
            switch ( event.data.signal ) {
                case LocalConnection.Signal.Opened:
                    if ( onOpen ) onOpen( connection );
                    break;
                case LocalConnection.Signal.Message:
                    if ( connection.onMessage ) connection.onMessage( event.data.message );
                    break;
                case LocalConnection.Signal.Closed:
                    connection.#channel.close();
                    if ( connection.onClose ) connection.onClose( event.data.reason );
                    break;
            }
        };
    }

    // FUNCTIONS //
    static open( timeout, onOpen, onFail ) { // Opens a conversation with the server of this browser, if it answers in time //
        let connectionId = generateUUID();
        let lobby = new BroadcastChannel( LocalConnection.LOBBY );
        let connection = new LocalConnection( connectionId, function() {
            clearTimeout( timer );
            lobby.close();
            onOpen( connection );
        } );
        let timer = setTimeout( function() {
            lobby.close();
            connection.close();
            onFail();
        }, timeout );
        let knock = function() {
            lobby.postMessage( { signal: LocalConnection.Signal.Knock, connectionId: connectionId } );
        };
        lobby.onmessage = function( event ) {
            if ( event.data.signal === LocalConnection.Signal.ServerStarted ) knock();
        };
        knock();
    }

    // METHODS //
    accept() { // Tells the client that the server is listening //
        this.#channel.postMessage( { signal: LocalConnection.Signal.Opened } );
    }
    send( message ) { // Sends a message to the other end //
        console.assert( message, "Null argument found on method", this, message );
        this.#channel.postMessage( { signal: LocalConnection.Signal.Message, message: message } );
    }
    close( reason ) { // Closes this conversation, and tells the reason to the other end //
        this.#channel.postMessage( { signal: LocalConnection.Signal.Closed, reason: reason } );
        this.#channel.close();
    }
}

class LocalListener { // Accepts the conversations with the other tabs, on behalf of a server //
    // INSTANCE PROPERTIES //
    #connectionIds = new Set(); // IDs of the conversations accepted so far, since a client may knock twice

    // CONSTRUCTOR //
    constructor( onConnect ) {
        console.assert( onConnect, "Null argument found on constructor", onConnect );
        let listener = this;
        let lobby = new BroadcastChannel( LocalConnection.LOBBY );
        lobby.onmessage = function( event ) {
            let connectionId = event.data.connectionId;
            if ( event.data.signal === LocalConnection.Signal.Knock && !listener.#connectionIds.has( connectionId ) ) {
                listener.#connectionIds.add( connectionId );
                let connection = new LocalConnection( connectionId );
                onConnect( connection );
                connection.accept();
            }
        };
        lobby.postMessage( { signal: LocalConnection.Signal.ServerStarted } );
    }
}

class RemoteConnection { // One end of a conversation through a WebSocket. Each message is a JSON text //
    // INSTANCE PROPERTIES //
    onMessage = null; // function that receives each message from the other end
    onClose = null;   // function that receives the reason why the conversation is over
    #socket;          // the WebSocket

    // CONSTRUCTOR //
    constructor( socket ) {
        console.assert( socket, "Null argument found on constructor", socket );
        let connection = this;
        this.#socket = socket;
        socket.onmessage = function( event ) {
            if ( connection.onMessage ) connection.onMessage( JSON.parse( event.data ) );
        };
        socket.onclose = function( event ) {
            if ( connection.onClose ) connection.onClose( event.reason || "The connection with the server is lost" );
        };
    }

    // FUNCTIONS //
    static getURL( address ) { // Gets the URL of the WebSocket for some address written by the player (e.g. "192.168.1.5:8080"), or null if it is not valid //
        try {
            /* A page with a secure address can use secure connections only */
            let isPageSecure = typeof window !== "undefined" && window.location.protocol === "https:";
            let url = new URL( address.includes( "://" ) ? address : ( isPageSecure ? "wss://" : "ws://" ) + address );
            if ( url.protocol === "http:" ) url.protocol = "ws:";
            if ( url.protocol === "https:" ) url.protocol = "wss:";
            return ( url.protocol === "ws:" || url.protocol === "wss:" ) ? url.href : null;
        } catch ( e ) {
            return null;
        }
    }
    static open( address, timeout, onOpen, onFail ) { // Opens a conversation with the server at some address, if it answers in time //
        let url = RemoteConnection.getURL( address );
        let socket;
        try {
            if ( url ) socket = new WebSocket( url );
        } catch ( e ) {
            console.warn( e.message ); /* e.g. a secure page cannot use an insecure address */
        }
        if ( !socket ) {
            onFail();
            return;
        }
        let timer = setTimeout( function() { socket.close(); }, timeout );
        socket.onclose = function() {
            clearTimeout( timer );
            onFail();
        };
        socket.onopen = function() {
            clearTimeout( timer );
            onOpen( new RemoteConnection( socket ) );
        };
    }

    // METHODS //
    send( message ) { // Sends a message to the other end //
        console.assert( message, "Null argument found on method", this, message );
        this.#socket.send( JSON.stringify( message ) );
    }
    close( reason ) { // Closes this conversation, and tells the reason to the other end //
        this.#socket.onclose = null;
        this.#socket.close( 1000, reason );
    }
}

// FUNCTIONS //

function openConnection( address, onOpen, onFail ) { // Contacts a server, wherever it is //
    console.assert( address && onOpen && onFail, "Null argument found on function", address, onOpen, onFail );
    if ( address === LocalConnection.ADDRESS ) {
        LocalConnection.open( 300, onOpen, onFail ); /* the tabs of the same browser answer immediately */
    } else {
        RemoteConnection.open( address, 10000, onOpen, onFail );
    }
}
