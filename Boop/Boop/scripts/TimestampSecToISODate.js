/**
    {
        "api":1,
        "name":"Timestamp [s] to ISO Date",
        "description":"Converts Unix timestamp (seconds since UNIX epoche to ISO 8601 String.",
        "author":"Christof Rath",
        "icon":"watch",
        "tags":"date,time,calendar,unix,timestamp"
    }
**/

function main(input) {

    let timestamp = parseInt(input.text)

    if (isNaN(timestamp)) {
        input.postError("Invalid Date")
    } else {
        let date = new Date(timestamp * 1000)
        input.text = date.toISOString()
    }
}
