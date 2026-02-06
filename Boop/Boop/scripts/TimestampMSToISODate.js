/**
    {
        "api":1,
        "name":"Timestamp [ms] to ISO Date",
        "description":"Converts Unix timestamp (milliseconds since UNIX epoche to ISO 8601 String.",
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
        let date = new Date(timestamp)
        input.text = date.toISOString()
    }
}
