//
// Creates a copy of all files in this project into a specified directory
//

import fsp from 'fs/promises';
import { constants, existsSync } from 'fs';
import path from 'path';
import process from 'process';
import { spawnSync } from 'child_process';

const verbose = process.argv.includes('--verbose');

const REPO_PATH = path.resolve(import.meta.dirname, '..');

const usage = () => {
  console.log(
    `Usage: ${path.basename(process.argv[1])} DEST_DIR [--verbose]
- DEST_DIR: Directory to create and copy files into. Must not exist yet, and must be
    outside of this project. If relative, it's resolved from the current directory.
--verbose: Enables verbose logging.
`
  );
};

/**
 * Runs a command to completion, showing its output.
 * @param {string} command
 * @param {Array<string>} args
 * @param {string} cwd Directory in which to run the command.
 * @throws {Error} If the command can't be run, or if it fails.
 */
const runCommand = (command, args, cwd) => {
  const { error, status, signal } = spawnSync(command, args, {
    cwd,
    stdio: 'inherit',
  });

  if (error || status !== 0) {
    const reason = error?.message ?? signal ?? `exit code ${status}`;
    throw new Error(
      `\`${[command, ...args].join(' ')}\` failed in ${cwd}: ${reason}`
    );
  }
};

/**
 * Resolves symlinks in a path that may not exist yet.
 * @param {string} targetPath Absolute path.
 * @returns {Promise<string>} Real path.
 */
const getRealPath = async (targetPath) => {
  try {
    return await fsp.realpath(targetPath);
  } catch (err) {
    if (err.code !== 'ENOENT') {
      throw err;
    }
    const parentPath = await getRealPath(path.dirname(targetPath));
    return path.join(parentPath, path.basename(targetPath));
  }
};

/**
 * Creates the destination directory.
 * @param {string} destDir Absolute path.
 * @throws {Error} If the directory already exists, or is inside this project.
 */
const createDestDir = async (destDir) => {
  let destDirExists = false;
  try {
    await fsp.access(destDir, constants.F_OK);
    destDirExists = true;
    // eslint-disable-next-line no-empty
  } catch {}

  if (destDirExists) {
    throw new Error(`Destination already exists: ${destDir}`);
  }

  const relPath = path.relative(
    await getRealPath(REPO_PATH),
    await getRealPath(destDir)
  );
  if (relPath.split(path.sep)[0] !== '..' && !path.isAbsolute(relPath)) {
    throw new Error(`Destination must be outside of this project: ${destDir}`);
  }

  await fsp.mkdir(destDir, { recursive: true });
};

/**
 * Finds this project's local Git exclude file, for ignore rules that aren't in `.gitignore`.
 * @returns {string|undefined} Absolute path. `undefined` if there is no such file, or if
 *  this project isn't a Git repo.
 */
const getLocalExcludePath = () => {
  const { status, stdout } = spawnSync(
    'git',
    ['rev-parse', '--show-prefix', '--git-path', 'info/exclude'],
    { cwd: REPO_PATH, encoding: 'utf8' }
  );
  const [prefix, excludePath] = (stdout ?? '').split('\n');

  // a prefix means that this project is only a subdirectory of some other repo
  if (status !== 0 || prefix || !excludePath) {
    return undefined;
  }

  const fullPath = path.resolve(REPO_PATH, excludePath);
  return existsSync(fullPath) ? fullPath : undefined;
};

/**
 * Lists all files in this project, except those ignored by Git.
 * @param {string} destDir Absolute path to the new, still empty, Git repo.
 * @returns {Array<string>} Paths relative to this project's root.
 * @throws {Error} If Git fails to list the files.
 */
const listFiles = (destDir) => {
  const localExcludePath = getLocalExcludePath();

  // NOTE: using the new repo's empty index makes all of this project's files 'untracked'
  //  (`--others`), so this also works if this project isn't a Git repo, e.g. if it was
  //  downloaded as an archive
  const { error, status, stdout, stderr } = spawnSync(
    'git',
    [
      `--git-dir=${path.join(destDir, '.git')}`,
      `--work-tree=${REPO_PATH}`,
      'ls-files',
      '--others',
      '--exclude-standard',
      ...(localExcludePath ? [`--exclude-from=${localExcludePath}`] : []),
      '-z', // separate with NUL, and don't quote special characters
    ],
    { cwd: REPO_PATH, encoding: 'utf8' }
  );

  if (error || status !== 0) {
    throw new Error(
      `Failed to list project files: ${error?.message ?? stderr.trim()}`
    );
  }

  return stdout.split('\0').filter((relPath) => {
    // Git lists a nested repo as a directory, without looking at what it ignores
    if (relPath.endsWith('/')) {
      console.log(`Skipping ${relPath}: Nested Git repo`);
      return false;
    }
    return !!relPath;
  });
};

const copyFiles = async (destDir) => {
  await Promise.all(
    listFiles(destDir).map((relPath) => {
      const destPath = path.join(destDir, relPath);
      verbose && console.log(`Copying ${relPath} to ${destPath}`);
      return fsp.cp(path.join(REPO_PATH, relPath), destPath, {
        force: true,
        preserveTimestamps: true,
      });
    })
  );

  console.log(`Project files copied to ${destDir}\n`);
};

//
// MAIN
//

if (!process.argv[2]) {
  console.error('ERROR: Provide a directory to create/copy to as a parameter');
  usage();
  process.exit(1);
}

// NOTE: npm always runs scripts from the project's root, and sets INIT_CWD to the directory
//  in which the user ran it
const destDir = path.resolve(
  process.env.INIT_CWD ?? process.cwd(),
  process.argv[2]
);

try {
  await createDestDir(destDir);

  console.log('Initializing new git repo');
  runCommand('git', ['init'], destDir);

  await copyFiles(destDir);

  console.log('Installing dependencies (npm)');
  runCommand('npm', ['install'], destDir);
} catch (err) {
  console.error(`ERROR: ${err.message}`);
  process.exit(1);
}

console.log(
  `\n💡 Remember to update the name, version, description, author, license,
  and other fields in ${path.join(destDir, 'package.json')}`
);
