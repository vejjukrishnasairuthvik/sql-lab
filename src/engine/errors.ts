/** Turn a raw SQLite error into a one-line, plain-English fix hint. */
export function translateError(raw: string): string {
  const msg = raw.trim();
  const lower = msg.toLowerCase();

  const ambiguous = msg.match(/ambiguous column name:\s*(\S+)/i);
  if (ambiguous) {
    return `"${ambiguous[1]}" exists in more than one table in this query. Write it as table.column (for example users.id) to say which one you mean.`;
  }
  const noColumn = msg.match(/no such column:\s*(\S+)/i);
  if (noColumn) {
    return `There is no column called "${noColumn[1]}" here. Check the spelling in the Schema Explorer, and remember a column only exists after you join the table that holds it.`;
  }
  const noTable = msg.match(/no such table:\s*(\S+)/i);
  if (noTable) {
    return `There is no table called "${noTable[1]}". Open the Schema Explorer to see the four or five tables this dataset actually has.`;
  }
  const noFunction = msg.match(/no such function:\s*(\S+)/i);
  if (noFunction) {
    return `SQLite does not know a function called ${noFunction[1]}(). Check the Dialect Note: some PostgreSQL or T-SQL functions do not exist in SQLite.`;
  }
  const argCount = msg.match(/wrong number of arguments to function (\S+?)\(\)/i);
  if (argCount) {
    return `${argCount[1]}() is being given the wrong number of arguments. Check the function signature in the Concept Refresh card.`;
  }
  const near = msg.match(/near "([^"]*)":\s*syntax error/i);
  if (near) {
    const token = near[1];
    return `SQLite could not parse the word "${token}". The usual causes: a missing comma, a missing quote, a clause in the wrong order (WHERE must come before GROUP BY), or a trailing AND.`;
  }
  if (lower.includes('misuse of aggregate')) {
    return 'An aggregate such as COUNT or SUM cannot sit in WHERE. Filter rows in WHERE, then filter groups in HAVING.';
  }
  if (lower.includes('misuse of window function')) {
    return 'A window function cannot be used in WHERE. Compute it in a subquery or CTE first, then filter the result.';
  }
  if (lower.includes('not in group by') || lower.includes('group by term out of range') || lower.includes('must appear in the group by')) {
    return 'Every column in SELECT must either be inside an aggregate or listed in GROUP BY. Add the missing column to GROUP BY.';
  }
  if (lower.includes('incomplete input')) {
    return 'The statement ends too early. A bracket or a quote is still open.';
  }
  if (lower.includes('unrecognized token')) {
    return 'SQLite hit a character it does not understand. Usually a stray quote, a smart quote pasted from a document, or a missing comma.';
  }
  if (lower.includes('datatype mismatch')) {
    return 'Two values of different types are being compared. Text needs single quotes: status = \'paid\'.';
  }
  if (lower.includes('no such column') || lower.includes('no such table')) {
    return 'Name not found. Check the Schema Explorer for the exact table and column names.';
  }
  if (lower.includes('sub-select returns') && lower.includes('columns')) {
    return 'A subquery used with a single = or > must return exactly one column. Use IN when the subquery returns a list.';
  }
  if (lower.includes('recursive') || lower.includes('stop condition')) {
    return 'The recursion never ends. Add a WHERE that terminates it, or a LIMIT.';
  }
  if (lower.includes('read-only')) {
    return 'This lab only runs SELECT statements. Reset DB restores the seeded data if you changed anything.';
  }
  if (lower.includes('more than one statement')) {
    return 'Run one statement at a time: delete everything after the first semicolon.';
  }
  return 'SQLite rejected the query. Compare it line by line with the Concept Refresh card, then use hint level 1.';
}
