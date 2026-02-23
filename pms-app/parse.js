const fs = require('fs');
const parser = require('@babel/parser');
const code = fs.readFileSync('src/pages/hod/TasksPage.jsx','utf8');
try {
  parser.parse(code,{sourceType:'module',plugins:['jsx','classProperties']});
  console.log('parse ok');
} catch (err) {
  console.log('parse error:', err.message);
  console.log('at', err.loc);
}
