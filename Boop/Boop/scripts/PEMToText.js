/**
    {
        "api":1,
        "name":"PEM to Text",
        "description":"Shows PEM encoded certificates and CSRs as readable text",
        "author":"Christof Rath",
        "icon":"identification",
        "tags":"pem,x509,certificate,csr,pkcs10,openssl,qualified,eidas,etsi,primesign"
    }
**/

const ASN1 = require('@boop/asn1js/asn1'),
    Base64 = require('@boop/asn1js/base64'),
    oids = require('@boop/asn1js/oids'),
    Hashes = require('@boop/hashes');

const PEM_BLOCK = /-----BEGIN ((?:X509 |NEW )?CERTIFICATE(?: REQUEST)?)-----[\s\S]*?-----END \1-----/g;

// Control, zero-width and bidi characters: a name containing a line break
// could otherwise fake a whole line of the output.
const UNSAFE = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g;

const PRIMESIGN_ARC = '1.2.40.0.39.';
const RSA_KEY = '1.2.840.113549.1.1.1';
const EC_KEY = '1.2.840.10045.2.1';
const EXTENSION_REQUEST = '1.2.840.113549.1.9.14';

const TAG = { INTEGER: 0x02, OCTET_STRING: 0x04, NULL: 0x05, OID: 0x06, SEQUENCE: 0x10 };
const STRING_TAGS = [0x0C, 0x12, 0x13, 0x14, 0x16, 0x1A, 0x1B, 0x1E];

// Where the usual name differs from the one in the asn1js dictionary
const NAMES = {
    '2.5.4.3': 'CN',
    '2.5.4.6': 'C',
    '2.5.4.7': 'L',
    '2.5.4.8': 'ST',
    '2.5.4.10': 'O',
    '2.5.4.11': 'OU',
    '2.5.4.97': 'organizationIdentifier',
    '1.2.840.10045.3.1.7': 'secp256r1',
    '1.2.840.10045.4.1': 'ecdsa-with-SHA1',
    '1.2.840.10045.4.3.1': 'ecdsa-with-SHA224',
    '1.2.840.10045.4.3.2': 'ecdsa-with-SHA256',
    '1.2.840.10045.4.3.3': 'ecdsa-with-SHA384',
    '1.2.840.10045.4.3.4': 'ecdsa-with-SHA512',
    '1.3.101.112': 'Ed25519',
    '1.3.101.113': 'Ed448'
};

const KEY_USAGES = ['digitalSignature', 'nonRepudiation', 'keyEncipherment', 'dataEncipherment',
    'keyAgreement', 'keyCertSign', 'cRLSign', 'encipherOnly', 'decipherOnly'];

const QC_TYPES = {
    '0.4.0.1862.1.6.1': 'esign (electronic signature)',
    '0.4.0.1862.1.6.2': 'eseal (electronic seal)',
    '0.4.0.1862.1.6.3': 'web (website authentication)'
};

const SEMANTICS = {
    '0.4.0.194121.1.1': 'natural person',
    '0.4.0.194121.1.2': 'legal person',
    '0.4.0.194121.1.3': 'natural person (eIDAS)',
    '0.4.0.194121.1.4': 'legal person (eIDAS)'
};

const QC_COMPLIANCE = '0.4.0.1862.1.1';
const QC_LEGISLATION = '0.4.0.1862.1.7';

// ETSI EN 319 412-5, ETSI TS 119 495 (PSD2) and RFC 3739.
// Each entry turns the statementInfo into lines of text.
const QC_STATEMENTS = {
    [QC_COMPLIANCE]: (info, legislation) => [legislation
        // EN 319 412-5, table 1A: not an EU qualified certificate in this case
        ? 'QcCompliance: a certificate qualified under the legislation of ' + countries(legislation)
        : 'QcCompliance: an EU qualified certificate'],
    '0.4.0.1862.1.2': info => ['QcLimitValue: ' + monetaryValue(info)],
    '0.4.0.1862.1.3': info => [`QcRetentionPeriod: ${integer(info)} years after expiry`],
    '0.4.0.1862.1.4': () => ['QcSSCD: the private key is in a qualified signature/seal creation device'],
    '0.4.0.1862.1.5': info => children(info).map(location => {
        const [url, language] = children(location);
        return `QcPDS: ${string(url)} (${string(language)})`;
    }),
    '0.4.0.1862.1.6': info => children(info).map(type => 'QcType: ' + (QC_TYPES[oid(type)] || named(oid(type)))),
    [QC_LEGISLATION]: info => ['QcCClegislation: ' + countries(info)],
    '0.4.0.1862.1.8': info => children(info).map(method => 'QcIdentMethod: ' + named(oid(method))),
    '0.4.0.1862.1.9': info => ['QcQSCDlegislation: device recognised as qualified in ' + countries(info)],
    '0.4.0.19495.2': info => {
        const [roles, authorityName, authorityId] = children(info);
        return [
            'PSD2:',
            ...children(roles).map(role => `  role: ${string(role.sub[1])}, ${named(oid(role.sub[0]))}`),
            `  competent authority: ${string(authorityName)} (${string(authorityId)})`
        ];
    },
    '1.3.6.1.5.5.7.11.1': info => semantics(info, 'pkixQCSyntax-v1'),
    '1.3.6.1.5.5.7.11.2': info => semantics(info, 'pkixQCSyntax-v2')
};

// Label and decoder per extension. A decoder turns the extension value into
// lines of text and may throw: the raw ASN.1 is shown in that case.
const EXTENSIONS = {
    '2.5.29.14': ['Subject key ID', value => [hex(expect(value, TAG.OCTET_STRING))]],
    '2.5.29.15': ['Key usage', value => [keyUsage(value)]],
    '2.5.29.17': ['Subject alt. name', value => children(value).flatMap(generalName)],
    '2.5.29.18': ['Issuer alt. name', value => children(value).flatMap(generalName)],
    '2.5.29.19': ['Basic constraints', basicConstraints],
    '2.5.29.31': ['CRL distribution', value => children(value).flatMap(distributionPoint)],
    '2.5.29.32': ['Policies', value => children(value).flatMap(policy)],
    '2.5.29.35': ['Authority key ID', value => children(value).flatMap(authorityKeyId)],
    '2.5.29.37': ['Ext. key usage', value => children(value).map(usage => named(oid(usage)))],
    '1.3.6.1.5.5.7.1.1': ['Authority info', value => children(value).map(accessDescription)],
    '1.3.6.1.5.5.7.1.3': ['QC statements', qcStatements],
    '0.4.0.194121.2.1': ['Short-term', value => {
        expect(value, TAG.NULL);
        return ['validity assured, short-term certificate (EN 319 412-1)'];
    }],
    '1.2.40.0.39.3.2': ['DN of the signer', name]
};

// ---- ASN.1 access

function expect(node, tagNumber) {
    if (!node || !node.tag.isUniversal() || node.tag.tagNumber !== tagNumber)
        throw new Error('Unexpected ASN.1 structure');
    return node;
}

function children(node) {
    return expect(node, TAG.SEQUENCE).sub;
}

function isContext(node, tagNumber) {
    return node.tag.tagClass === 2 && node.tag.tagNumber === tagNumber;
}

function oid(node) {
    return expect(node, TAG.OID).content().split('\n')[0]; // asn1js appends the name
}

function integer(node) {
    expect(node, TAG.INTEGER);
    return BigInt.asIntN(node.length * 8, BigInt('0x' + rawHex(node)));
}

function isString(node) {
    return node.tag.isUniversal() && STRING_TAGS.includes(node.tag.tagNumber);
}

function string(node) {
    if (!node || !isString(node))
        throw new Error('Unexpected ASN.1 structure');
    return node.content();
}

/** Content as binary string, for implicitly tagged strings. */
function bytes(node) {
    return node.stream.parseStringISO(node.posContent(), node.posEnd());
}

function rawHex(node, skip = 0) {
    return node.stream.hexDump(node.posContent() + skip, node.posEnd(), true).toLowerCase();
}

function colons(digits) {
    return (digits.match(/../g) || []).join(':');
}

function hex(node) {
    return colons(rawHex(node));
}

function hexLines(node, skip) {
    return colons(rawHex(node, skip)).match(/.{1,96}/g) || [];
}

/** The asn1js output, for everything this script does not understand. */
function dump(node) {
    try {
        return node.toPrettyString().trimEnd().split('\n');
    } catch (error) { // e.g. invalid UTF-8
        return hexLines(node);
    }
}

function indent(lines) {
    return lines.map(line => '  ' + line);
}

// ---- Names

function shortName(id) {
    return NAMES[id] || (oids[id] && oids[id].d);
}

function named(id) {
    const known = shortName(id) || (id.startsWith(PRIMESIGN_ARC) && 'unknown PrimeSign OID');
    return known ? `${known} (${id})` : id;
}

function name(node) {
    return children(node).map(rdn => rdn.sub.map(attribute => {
        const [type, value] = children(attribute),
            id = oid(type);
        return `${shortName(id) || id}: ${isString(value) ? string(value) : dump(value).join(' ')}`;
    }).join(' + '));
}

function generalName(node) {
    if (isContext(node, 1)) return ['email: ' + bytes(node)];
    if (isContext(node, 2)) return ['DNS: ' + bytes(node)];
    if (isContext(node, 4)) return ['DN: ' + name(node.sub[0]).join(', ')];
    if (isContext(node, 6)) return ['URI: ' + bytes(node)];
    if (isContext(node, 7)) return ['IP: ' + ipAddress(node)];
    return dump(node);
}

function ipAddress(node) {
    const digits = rawHex(node);
    return digits.length === 8
        ? digits.match(/../g).map(byte => parseInt(byte, 16)).join('.')
        : digits.match(/.{1,4}/g).join(':');
}

// ---- Extensions

function keyUsage(node) {
    const bits = expect(node, 0x03).stream.parseBitString(node.posContent(), node.posEnd(), Infinity).str;
    return [...bits]
        .map((bit, i) => bit === '1' && (KEY_USAGES[i] || 'bit ' + i))
        .filter(Boolean)
        .join(', ');
}

function basicConstraints(node) {
    const fields = children(node),
        pathLength = fields.find(field => field.tag.tagNumber === TAG.INTEGER),
        ca = fields.some(field => field.typeName() === 'BOOLEAN' && field.content() === 'true');
    return [`CA: ${ca ? 'True' : 'False'}`].concat(pathLength ? [`path length: ${integer(pathLength)}`] : []);
}

function authorityKeyId(node) {
    if (isContext(node, 0)) return [hex(node)];
    if (isContext(node, 1)) return node.sub.flatMap(generalName).map(line => 'issuer ' + line);
    if (isContext(node, 2)) return ['serial: 0x' + rawHex(node)];
    return dump(node);
}

function distributionPoint(node) {
    return children(node).flatMap(field => {
        if (isContext(field, 0) && isContext(field.sub[0], 0)) return field.sub[0].sub.flatMap(generalName);
        if (isContext(field, 2)) return field.sub.flatMap(generalName).map(line => 'CRL issuer ' + line);
        return dump(field);
    });
}

function accessDescription(node) {
    const [method, location] = children(node),
        id = oid(method);
    return `${shortName(id) || id}: ${generalName(location).join(' ').replace(/^URI: /, '')}`;
}

function policy(node) {
    const [id, qualifiers] = children(node);
    return [named(oid(id)), ...indent(qualifiers ? children(qualifiers).flatMap(policyQualifier) : [])];
}

function policyQualifier(node) {
    const [id, qualifier] = children(node);
    switch (oid(id)) {
    case '1.3.6.1.5.5.7.2.1':
        return ['CPS: ' + string(qualifier)];
    case '1.3.6.1.5.5.7.2.2':
        return children(qualifier).map(field => {
            if (isString(field)) return 'notice: ' + string(field);
            const [organization, numbers] = children(field);
            return `notice reference: ${string(organization)}, no. ${children(numbers).map(integer).join(', ')}`;
        });
    }
    return [named(oid(id)), ...indent(dump(qualifier))];
}

function qcStatements(node) {
    const statements = children(node).map(children),
        legislation = statements.find(([id]) => oid(id) === QC_LEGISLATION);
    return statements.flatMap(([id, info]) => {
        const decode = QC_STATEMENTS[oid(id)];
        if (decode) {
            try {
                const lines = decode(info, legislation && legislation[1]);
                if (lines.length) return lines;
            } catch (error) {
                // not as specified, show it raw
            }
        }
        return [named(oid(id)), ...indent(info ? dump(info) : [])];
    });
}

function countries(node) {
    return children(node).map(string).join(', ');
}

function monetaryValue(node) {
    const [currency, amount, exponent] = children(node),
        unit = isString(currency) ? string(currency) : 'currency ' + integer(currency),
        factor = `${integer(amount)} × 10^${integer(exponent)}`;
    // the exponent is untrusted: do not calculate absurdly large numbers
    return integer(exponent) >= 0n && integer(exponent) <= 18n
        ? `${integer(amount) * 10n ** integer(exponent)} ${unit} (${factor})`
        : `${factor} ${unit}`;
}

function semantics(node, syntax) {
    return (node ? children(node) : []).flatMap(field => {
        if (field.tag.tagNumber === TAG.OID)
            return [`semantics identifier: ${SEMANTICS[oid(field)] || named(oid(field))} (${syntax})`];
        return children(field).flatMap(generalName).map(line => `name registration authority: ${line} (${syntax})`);
    });
}

/** Rows for a list of extensions: every extension is shown, understood or not. */
function extensions(node) {
    return children(node).map(extension => {
        const fields = children(extension),
            id = oid(fields[0]),
            value = expect(fields[fields.length - 1], TAG.OCTET_STRING),
            critical = fields.length === 3 && fields[1].content() === 'true',
            [label, decode] = EXTENSIONS[id] || [named(id)],
            raw = () => value.sub ? value.sub.flatMap(dump) : dump(value);
        let lines;
        try {
            if (decode && value.sub.length !== 1)
                throw new Error('Unexpected ASN.1 structure');
            lines = decode ? decode(value.sub[0]) : raw();
        } catch (error) {
            lines = ['(not as specified, raw ASN.1)', ...raw()];
        }
        return [label + (critical ? ' (critical)' : ''), lines];
    });
}

// ---- Certificate and CSR

function algorithm(node) {
    const [id, parameters] = children(node);
    return [named(oid(id)), ...(parameters && parameters.typeName() !== 'NULL' ? dump(parameters) : [])];
}

/** Description and value of a SubjectPublicKeyInfo. */
function publicKey(node) {
    const [algorithmId, key] = children(node),
        [type, parameters] = children(algorithmId);
    if (oid(type) === RSA_KEY && key.sub) {
        const [modulus, exponent] = children(key.sub[0]);
        return [
            [`RSA ${integer(modulus).toString(2).length} bit, exponent ${integer(exponent)}`],
            hexLines(modulus, rawHex(modulus).startsWith('00') ? 1 : 0) // without the sign byte, like openssl
        ];
    }
    const curve = oid(type) === EC_KEY && parameters && parameters.tag.tagNumber === TAG.OID && oid(parameters);
    return [curve ? [`EC ${shortName(curve) || curve}`] : algorithm(algorithmId), hexLines(key, 1)];
}

function serialNumber(node) {
    const serial = integer(node),
        digits = serial.toString(16);
    return `${serial} (${serial < 0n ? digits.replace('-', '-0x') : '0x' + digits})`;
}

function validity(node) {
    const [from, to] = children(node).map(time => time.content());
    return (from.endsWith(' UTC') && to.endsWith(' UTC') ? from.slice(0, -4) : from) + ' – ' + to;
}

function certificate(asn1) {
    const [tbs, signatureAlgorithm, signature] = children(asn1),
        fields = [...children(tbs)],
        version = isContext(fields[0], 0) ? integer(fields.shift().sub[0]) + 1n : 1n,
        [serial, tbsAlgorithm, issuer, valid, subject, keyInfo, ...optional] = fields,
        [keyDescription, keyValue] = publicKey(keyInfo),
        der = asn1.stream.parseStringISO(asn1.posStart(), asn1.posEnd());
    return format('certificate (decoded only, signature and trust not verified)', [
        ['Subject', name(subject)],
        ['Issuer', name(issuer)],
        ['Version', [`${version}`]],
        ['Serial', [serialNumber(serial)]],
        ['Valid', [validity(valid)]],
        ['Public key', keyDescription],
        ['Signature', algorithm(signatureAlgorithm)],
        // RFC 5280 requires both to be the same
        ...(tbsAlgorithm.toHexString() === signatureAlgorithm.toHexString()
            ? [] : [['Signature mismatch', ['signed part says:', ...algorithm(tbsAlgorithm)]]]),
        ...optional.flatMap(field => {
            if (isContext(field, 3)) return extensions(field.sub[0]);
            return [[isContext(field, 1) ? 'Issuer unique ID' : 'Subject unique ID', dump(field)]];
        }),
        ['Public key value', keyValue],
        ['Signature value', hexLines(signature, 1)],
        ['SHA-256', [colons(new Hashes.SHA256({ utf8: false }).hex(der))]]
    ]);
}

function certificateRequest(asn1) {
    const [info, signatureAlgorithm, signature] = children(asn1),
        [, subject, keyInfo, attributes] = children(info),
        [keyDescription, keyValue] = publicKey(keyInfo);
    return format('certificate request (PKCS#10, decoded only, signature not verified)', [
        ['Subject', name(subject)],
        ['Public key', keyDescription],
        ['Signature', algorithm(signatureAlgorithm)],
        ...(attributes ? attributes.sub : []).flatMap(attribute => {
            const [type, values] = children(attribute);
            if (oid(type) === EXTENSION_REQUEST) return values.sub.flatMap(extensions);
            return [[named(oid(type)), values.sub.flatMap(value => isString(value) ? [string(value)] : dump(value))]];
        }),
        ['Public key value', keyValue],
        ['Signature value', hexLines(signature, 1)]
    ]);
}

function format(title, rows) {
    const width = Math.max(...rows.map(([label]) => label.length)) + 2;
    return [title, ...rows.flatMap(([label, lines]) => (lines.length ? lines : ['(empty)']).map((line, i) =>
        (i ? '' : label).padEnd(width) + line.replace(UNSAFE, escapeCharacter)))].join('\n');
}

function escapeCharacter(character) {
    return '\\u' + character.charCodeAt(0).toString(16).padStart(4, '0');
}

function pemToText(pem, label) {
    const der = Base64.unarmor(pem),
        asn1 = ASN1.decode(der);
    if (asn1.posEnd() !== der.length)
        throw new Error('unexpected data after the end');
    return label.endsWith('REQUEST') ? certificateRequest(asn1) : certificate(asn1);
}

function main(state) {
    const count = (state.text.match(PEM_BLOCK) || []).length,
        errors = [];
    if (!count) {
        state.postError('No PEM encoded certificate or CSR found');
        return;
    }
    let index = 0;
    const text = state.text.replace(PEM_BLOCK, (pem, label) => {
        const gap = ++index < count ? '\n\n' : ''; // set the certificates of a chain apart
        try {
            return pemToText(pem, label) + gap;
        } catch (error) { // asn1js throws plain strings
            errors.push(error.message || error);
            return pem;
        }
    });
    if (errors.length < count)
        state.text = text;
    if (errors.length)
        state.postError(`${errors.length} of ${count} not decoded: ${errors[0]}`);
}
