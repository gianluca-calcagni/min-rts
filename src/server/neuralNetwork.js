"use strict";

// Neural networks, just enough to play with a trained model. The training happens somewhere else (see python/minrts/train_ppo.py).
// This file does not depend on any other: a network knows nothing about the game.

// CLASSES //

class NeuralNetwork { // A sequence of fully connected layers, also known as a multilayer perceptron //
    // INSTANCE PROPERTIES //
    layers; // list of { inputs, outputs, weights, biases }, where weights has one row for each output

    // CONSTRUCTOR //
    constructor( model ) { // The argument is a list of layers whose numbers are encoded as text: see python/minrts/export_model.py //
        console.assert( model && model.length > 0, "Invalid argument found on constructor", model );
        this.layers = model.map( function( layer ) {
            let weights = NeuralNetwork.decodeNumbers( layer.weights );
            let biases = NeuralNetwork.decodeNumbers( layer.biases );
            console.assert( weights.length === layer.inputs * layer.outputs && biases.length === layer.outputs, "Invalid layer found on constructor", layer );
            return { inputs: layer.inputs, outputs: layer.outputs, weights: weights, biases: biases };
        } );
    }

    // FUNCTIONS //
    static applyLayer( layer, values ) { // Gets the outputs of one layer //
        console.assert( layer && values, "Null argument found on function", layer, values );
        let outputs = [];
        for ( let i = 0; i < layer.outputs; ++i ) {
            let sum = layer.biases[ i ];
            for ( let j = 0; j < layer.inputs; ++j ) {
                sum += layer.weights[ i * layer.inputs + j ] * values[ j ];
            }
            outputs.push( sum );
        }
        return outputs;
    }
    static getProbabilities( outputs ) { // Turns some outputs into probabilities: the higher the output, the more likely it is (softmax) //
        console.assert( outputs, "Null argument found on function", outputs );
        let highestOutput = Math.max( ...outputs );
        let weights = outputs.map( function( output ) { return Math.exp( output - highestOutput ); } );
        let total = weights.reduce( function( sum, weight ) { return sum + weight; }, 0 );
        return weights.map( function( weight ) { return weight / total; } );
    }
    static decodeNumbers( text ) { // Decodes a list of 32-bit numbers in base64 //
        console.assert( typeof text === "string", "Invalid argument found on function", text );
        let bytes = Uint8Array.from( atob( text ), function( character ) { return character.charCodeAt( 0 ); } );
        return new Float32Array( bytes.buffer );
    }

    // METHODS //
    getOutputs( inputs ) { // Gets the outputs of the last layer. The negative outputs of all the other layers become zero (ReLU) //
        /* If there are more inputs than those that the network has learnt to read, the last ones are ignored: it is how the older models play when something is added to the observations */
        console.assert( inputs.length >= this.layers[ 0 ].inputs, "Invalid argument found on method", this, inputs );
        let values = inputs;
        for ( let i = 0; i < this.layers.length; ++i ) {
            if ( i > 0 ) values = values.map( function( value ) { return Math.max( 0, value ); } );
            values = NeuralNetwork.applyLayer( this.layers[ i ], values );
        }
        return values;
    }
}
