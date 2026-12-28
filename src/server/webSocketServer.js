"use strict";

// The WebSocket protocol (RFC 6455), seen from the server. For Node.js only, which includes a WebSocket client but not a server.

const crypto = require( "crypto" );

// CLASSES //

class ServerWebSocket { // One end of a WebSocket. It offers the same methods and events as the WebSocket of the browsers: send(), close(), onmessage, and onclose //
    // INSTANCE PROPERTIES //
    onmessage = null;            // function that receives { data }, where data is a text
    onclose = null;              // function that receives { reason }
    #socket;                     // the connection of Node.js
    #received = Buffer.alloc(0); // bytes received so far that do not form a whole frame yet
    #fragments = [];             // parts of a message that has not been completed yet
    #isClosing = false;          // true if this end has already said goodbye
    #isClosed = false;           // true if the connection is over
    #isAlive = true;             // true if the other end has given some sign of life recently
    #heartbeat;                  // timer that checks if the other end is alive

    // STATIC PROPERTIES //
    static HANDSHAKE_SUFFIX = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"; // text defined by the protocol
    static MAX_MESSAGE_LENGTH = 1024*1024; // bytes
    static HEARTBEAT_TIME = 30000;         // milliseconds between two checks
    static Opcode = Object.freeze({
        "Continuation": 0,
        "Text":         1,
        "Close":        8,
        "Ping":         9,
        "Pong":         10
    });
    static CloseCode = Object.freeze({
        "Normal":        1000,
        "ProtocolError": 1002,
        "InvalidData":   1003,
        "TooBig":        1009
    });

    // CONSTRUCTOR //
    constructor( socket ) {
        console.assert( socket, "Null argument found on constructor", socket );
        let webSocket = this;
        this.#socket = socket;
        socket.setNoDelay( true ); // the messages are small, and each one is waiting for an answer
        socket.on( "data", function( bytes ) { webSocket.#receive( bytes ); } );
        socket.on( "close", function() { webSocket.#finish( "" ); } );
        socket.on( "end", function() { socket.end(); } );
        socket.on( "error", function() { socket.destroy(); } );
        this.#heartbeat = setInterval( function() {
            if ( !webSocket.#isAlive ) socket.destroy();
            webSocket.#isAlive = false;
            webSocket.#sendFrame( ServerWebSocket.Opcode.Ping, Buffer.alloc( 0 ) );
        }, ServerWebSocket.HEARTBEAT_TIME );
    }

    // FUNCTIONS //
    static accept( request, socket ) { // Accepts the request of a client to open a WebSocket. Returns null if the request is not valid //
        console.assert( request && socket, "Null argument found on function", request, socket );
        let key = request.headers[ "sec-websocket-key" ];
        let isValid = request.method === "GET" && key && String( request.headers.upgrade ).toLowerCase() === "websocket" && request.headers[ "sec-websocket-version" ] === "13";
        if ( !isValid ) {
            socket.end( "HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n" );
            return null;
        }
        let answer = crypto.createHash( "sha1" ).update( key + ServerWebSocket.HANDSHAKE_SUFFIX ).digest( "base64" );
        socket.write( "HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: " + answer + "\r\n\r\n" );
        return new ServerWebSocket( socket );
    }

    // METHODS //
    send( text ) { // Sends a text to the other end //
        console.assert( typeof text === "string", "Invalid argument found on method", this, text );
        this.#sendFrame( ServerWebSocket.Opcode.Text, Buffer.from( text, "utf8" ) );
    }
    close( code = ServerWebSocket.CloseCode.Normal, reason = "" ) { // Says goodbye to the other end, then closes the connection //
        if ( this.#isClosing ) return;
        let socket = this.#socket;
        let payload = Buffer.concat( [ Buffer.alloc( 2 ), Buffer.from( reason, "utf8" ) ] );
        payload.writeUInt16BE( code );
        this.#sendFrame( ServerWebSocket.Opcode.Close, payload );
        this.#isClosing = true;
        socket.end();
        setTimeout( function() { socket.destroy(); }, 2000 ).unref(); // in case that the other end does not close it
    }
    #finish( reason ) { // Takes note that the connection is over //
        if ( this.#isClosed ) return;
        this.#isClosed = true;
        this.#isClosing = true;
        clearInterval( this.#heartbeat );
        if ( this.onclose ) this.onclose( { reason: reason } );
    }
    #sendFrame( opcode, payload ) { // Sends a frame. Each message fits in one frame, because its length has no practical limit //
        console.assert( Number.isInteger(opcode) && payload, "Null argument found on method", this, opcode, payload );
        if ( this.#isClosing || this.#socket.destroyed ) return;
        let header;
        if ( payload.length < 126 ) {
            header = Buffer.from( [ 0x80 | opcode, payload.length ] );
        } else if ( payload.length < 65536 ) {
            header = Buffer.from( [ 0x80 | opcode, 126, 0, 0 ] );
            header.writeUInt16BE( payload.length, 2 );
        } else {
            header = Buffer.from( [ 0x80 | opcode, 127, 0, 0, 0, 0, 0, 0, 0, 0 ] );
            header.writeUInt32BE( payload.length, 6 );
        }
        this.#socket.write( Buffer.concat( [ header, payload ] ) );
    }
    #receive( bytes ) { // Reads all the frames that are complete //
        console.assert( bytes, "Null argument found on method", this, bytes );
        this.#isAlive = true;
        this.#received = Buffer.concat( [ this.#received, bytes ] );
        while ( !this.#isClosing && this.#readFrame() );
    }
    #readFrame() { // Reads the next frame, or returns false if it is not complete yet //
        let received = this.#received;
        if ( received.length < 2 ) return false;
        let isLast = ( received[ 0 ] & 0x80 ) !== 0;
        let opcode = received[ 0 ] & 0x0F;
        let isMasked = ( received[ 1 ] & 0x80 ) !== 0;
        let length = received[ 1 ] & 0x7F;
        let start = 2;
        if ( length === 126 ) {
            if ( received.length < 4 ) return false;
            length = received.readUInt16BE( 2 );
            start = 4;
        } else if ( length === 127 ) {
            if ( received.length < 10 ) return false;
            length = Number( received.readBigUInt64BE( 2 ) );
            start = 10;
        }

        // Check the frame: the clients must mask all their data, and the extensions are not supported //
        let isControl = opcode >= ServerWebSocket.Opcode.Close;
        if ( !isMasked || ( received[ 0 ] & 0x70 ) !== 0 || ( isControl && ( !isLast || length > 125 ) ) ) {
            this.close( ServerWebSocket.CloseCode.ProtocolError, "Wrong frame" );
            return false;
        }
        let previousLength = this.#fragments.reduce( function( sum, fragment ) { return sum + fragment.length; }, 0 );
        if ( previousLength + length > ServerWebSocket.MAX_MESSAGE_LENGTH ) {
            this.close( ServerWebSocket.CloseCode.TooBig, "The message is too big" );
            return false;
        }

        // Read the data //
        let end = start + 4 + length;
        if ( received.length < end ) return false;
        let mask = received.subarray( start, start + 4 );
        let payload = Buffer.from( received.subarray( start + 4, end ) );
        for ( let i = 0; i < payload.length; ++i ) {
            payload[ i ] ^= mask[ i % 4 ];
        }
        this.#received = received.subarray( end );
        this.#handleFrame( opcode, payload, isLast );
        return true;
    }
    #handleFrame( opcode, payload, isLast ) { // Reacts to a frame //
        console.assert( Number.isInteger(opcode) && payload, "Null argument found on method", this, opcode, payload );
        switch ( opcode ) {
            case ServerWebSocket.Opcode.Text:
            case ServerWebSocket.Opcode.Continuation:
                if ( ( opcode === ServerWebSocket.Opcode.Text ) !== ( this.#fragments.length === 0 ) ) {
                    this.close( ServerWebSocket.CloseCode.ProtocolError, "Wrong fragment" );
                    return;
                }
                this.#fragments.push( payload );
                if ( isLast ) {
                    let text = Buffer.concat( this.#fragments ).toString( "utf8" );
                    this.#fragments = [];
                    if ( this.onmessage ) this.onmessage( { data: text } );
                }
                break;
            case ServerWebSocket.Opcode.Close:
                let reason = payload.subarray( 2 ).toString( "utf8" );
                this.close();
                this.#finish( reason );
                break;
            case ServerWebSocket.Opcode.Ping:
                this.#sendFrame( ServerWebSocket.Opcode.Pong, payload );
                break;
            case ServerWebSocket.Opcode.Pong:
                break;
            default:
                this.close( ServerWebSocket.CloseCode.InvalidData, "Only texts are accepted" );
                break;
        }
    }
}

module.exports = { ServerWebSocket };
