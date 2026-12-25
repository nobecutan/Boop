/**
 {
   "api": 1,
   "name": "Binary to Decimal",
   "description": "Converts binary values to decimal.",
   "author": "Maurice",
   "icon": "metamorphose",
   "tags": "decimal,binary,dec,bin"
 }
 **/

function main(state) {
  var text = state.text;
  var lines = text.split(/\n/);
  var result = "";

  for (const index in lines) {
    var text = lines[index].trim();
    // BigInt keeps integers beyond MAX_SAFE_INTEGER exact
    var match = /^([+-]?)([01]+)$/.exec(text);
    var number = match ? BigInt("0b" + match[2]) : parseInt(text, 2);
    var decimal = (match && match[1] === "-" ? -number : number).toString();

    if (isNaN(decimal)) {
      result += text;
    } else {
      result += decimal;
    }

    result += "\n";
  }

  state.text = result.trim();
}
