import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  codeLanguages,
  codingPracticeStarterCode,
  playgroundBoilerplates,
} from '../src/data/playgroundTemplates.js';

test('playground offers executable boilerplates for each supported Judge0 language', () => {
  assert.deepEqual(codeLanguages.map((language) => language.value), ['c', 'cpp', 'java', 'python', 'javascript']);
  assert.deepEqual(Object.keys(playgroundBoilerplates).sort(), codeLanguages.map((language) => language.value).sort());
  assert.match(playgroundBoilerplates.c, /#include <stdio\.h>[\s\S]*int main\(void\)[\s\S]*return 0;/);
  assert.match(playgroundBoilerplates.cpp, /#include <iostream>[\s\S]*using namespace std;[\s\S]*int main\(\)[\s\S]*return 0;/);
  assert.match(playgroundBoilerplates.java, /public class Main[\s\S]*public static void main\(String\[\] args\)/);
  assert.match(playgroundBoilerplates.python, /if __name__ == "__main__":/);
  assert.match(playgroundBoilerplates.javascript, /function main\(\)[\s\S]*main\(\);/);
  assert.ok(Object.values(codingPracticeStarterCode).every((source) => source.length > 0));
});
