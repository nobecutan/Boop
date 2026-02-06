/**
    {
        "api":1,
        "name":"ASN.1 Decode",
        "description":"Decodes your text from ASN.1 PEM encoding",
        "author":"See Source",
        "icon":"metamorphose",
        "tags":"asn1,btoa,decode"
    }
**/

const ASN1 = require('@boop/asn1js/asn1'),
    Hex = require('@boop/asn1js/hex'),
    Base64 = require('@boop/asn1js/base64'),
    Int10 = require('@boop/asn1js/int10'),
    oids = require('@boop/asn1js/oids'),
    reHex = /^\s*(?:[0-9A-Fa-f][0-9A-Fa-f]\s*)+$/;

function main(input) {
    
    console.log(input.text);
    try {
        var val = input.text;
        var der = reHex.test(val) ? Hex.decode(val) : Base64.unarmor(val);
        console.log(der);
        var asn1 = ASN1.decode(der);
        console.log(asn1);
        input.text = asn1.toPrettyString();
    } catch (error) {
        input.postError("Failed to Convert");
    }
    
}
