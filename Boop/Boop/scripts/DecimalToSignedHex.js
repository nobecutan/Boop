/**
 {
   "api": 1,
   "name": "Decimal to Signed Hex",
   "description": "Converts decimal values to two's complement hexadecimal, like an ASN.1 INTEGER.",
   "author": "Christof Rath",
   "icon": "metamorphose",
   "tags": "decimal,hexadecimal,dec,hex,signed,asn1,der,integer"
 }
 **/

/* This code is basically from:
 * https://coolaj86.com/articles/convert-decimal-to-hex-with-js-bigints/
 */
function bnToHex(input) {
  try {
    bn = BigInt(input);
  } catch {
    return input;
  }

  var pos = true;
  if (bn < 0) {
    pos = false;
    bn = bitnot(bn);
  }

  var hex = bn.toString(16);
  if (hex.length % 2) { hex = '0' + hex; }

  if (pos && (0x80 & parseInt(hex.slice(0, 2), 16))) {
    hex = '00' + hex;
  }

  return hex;
}

function bitnot(bn) {
  bn = -bn;
  var bin = (bn).toString(2)
  var prefix = '';
  while (bin.length % 8) { bin = '0' + bin; }
  if ('1' === bin[0] && -1 !== bin.slice(1).indexOf('1')) {
    prefix = '11111111';
  }
  bin = bin.split('').map(function (i) {
    return '0' === i ? '1' : '0';
  }).join('');
  return BigInt('0b' + prefix + bin) + BigInt(1);
}

function main(state) {
  var text = state.text;
  var lines = text.split(/\n/);
  var result = "";

  for (const index in lines) {
    var text = lines[index].trim();

    if (text.length > 0) {
      result += bnToHex(text);
    }

    result += "\n";
  }

  state.text = result.trim();
}
