const fs = require('fs');
const parser = require('@babel/parser');
const code = fs.readFileSync('src/pages/hod/TasksPage.jsx','utf8');
const idx = code.indexOf('function CreateTaskModal');
const snippet = code.slice(0, idx);
try {
  parser.parse(snippet,{sourceType:'module',plugins:['jsx','classProperties']});
  console.log('partial ok');
} catch (err) {
  console.log('partial parse error:', err.loc, err.message);
}
