/**
 {
   "api": 1,
   "name": "Signed Hex to Dec",
   "description": "Converts two's complement hexadecimal, like an ASN.1 INTEGER, to decimal.",
   "author": "Christof Rath",
   "icon": "metamorphose",
   "tags": "decimal,hexadecimal,dec,hex,signed,asn1,der,integer"
 }
 **/

 /* This code is basically from:
  * https://coolaj86.com/articles/convert-hex-to-decimal-with-js-bigints/
  */
 function hexToBn(input) {
  hex = input.replace(/^0x/, '');
    console.log(hex)
  if (hex.length % 2) {
    hex = '0' + hex;
  }

  var highbyte = parseInt(hex.slice(0, 2), 16)
  try {
    var bn = BigInt('0x' + hex);
  } catch {
    return input;
  }

  if (0x80 & highbyte) {
    // bn = ~bn; WRONG in JS (would work in other languages)

    // manually perform two's compliment (flip bits, add one)
    // (because JS binary operators are incorrect for negatives)
    bn = BigInt('0b' + bn.toString(2).split('').map(function (i) {
      return '0' === i ? 1 : 0
    }).join('')) + BigInt(1);
    // add the sign character to output string (bytes are unaffected)
    bn = -bn;
  }

  return bn;
}

function main(state) {
  var text = state.text;
  var lines = text.split(/\n/);
  var result = "";

  for (const index in lines) {
    var text = lines[index].trim();

    if (text.length > 0) {
      result += hexToBn(text);
    }

    result += "\n";
  }

  state.text = result.trim();
}
