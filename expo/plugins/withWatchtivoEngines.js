const { withPodfileProperties, withXcodeProject } = require('expo/config-plugins');

/** Voegt de Swift-pakketten met AetherEngine en KSPlayer toe aan het iOS-project (alleen voor de eigen app). */
const PACKAGES = [
  { name: 'WatchtivoAether', path: '../native/WatchtivoAether' },
  { name: 'WatchtivoKS', path: '../native/WatchtivoKS' },
];

/** expo-image en KSPlayer brengen allebei libdav1d mee, en die mag er maar één keer in. Die van expo-image is alleen voor AVIF-plaatjes. */
const withoutImageDav1d = (config) => withPodfileProperties(config, (c) => { c.modResults['expo-image.disable-libdav1d'] = 'true'; return c; });

module.exports = (config) =>
  withXcodeProject(withoutImageDav1d(config), (c) => {
    const project = c.modResults;
    const objects = project.hash.project.objects;
    const section = (name) => (objects[name] ??= {});
    const root = project.getFirstProject().firstProject;
    const target = project.getFirstTarget().firstTarget;
    const frameworks = project.pbxFrameworksBuildPhaseObj(project.getFirstTarget().uuid);
    root.packageReferences ??= [];
    target.packageProductDependencies ??= [];

    // De twee pakketten zijn losse (dynamische) onderdelen: alleen koppelen is niet genoeg, ze moeten ook mee in de app.
    // Anders sluit iOS de app meteen bij het openen.
    const copyID = project.generateUuid();
    const copyFiles = [];
    section('PBXCopyFilesBuildPhase')[copyID] = { isa: 'PBXCopyFilesBuildPhase', buildActionMask: 2147483647, dstPath: '""', dstSubfolderSpec: 10, files: copyFiles, name: '"Embed Watchtivo Engines"', runOnlyForDeploymentPostprocessing: 0 };
    section('PBXCopyFilesBuildPhase')[`${copyID}_comment`] = 'Embed Watchtivo Engines';

    for (const { name, path } of PACKAGES) {
      const exists = Object.values(section('XCLocalSwiftPackageReference')).some((x) => x && x.relativePath === path);
      if (exists) continue;
      const ref = project.generateUuid();
      const product = project.generateUuid();
      const build = project.generateUuid();
      section('XCLocalSwiftPackageReference')[ref] = { isa: 'XCLocalSwiftPackageReference', relativePath: path };
      section('XCLocalSwiftPackageReference')[`${ref}_comment`] = `XCLocalSwiftPackageReference "${path}"`;
      section('XCSwiftPackageProductDependency')[product] = { isa: 'XCSwiftPackageProductDependency', productName: name };
      section('XCSwiftPackageProductDependency')[`${product}_comment`] = name;
      section('PBXBuildFile')[build] = { isa: 'PBXBuildFile', productRef: product, productRef_comment: name };
      section('PBXBuildFile')[`${build}_comment`] = `${name} in Frameworks`;
      root.packageReferences.push({ value: ref, comment: `XCLocalSwiftPackageReference "${path}"` });
      target.packageProductDependencies.push({ value: product, comment: name });
      frameworks.files.push({ value: build, comment: `${name} in Frameworks` });
      const embed = project.generateUuid();
      section('PBXBuildFile')[embed] = { isa: 'PBXBuildFile', productRef: product, productRef_comment: name, settings: { ATTRIBUTES: ['CodeSignOnCopy', 'RemoveHeadersOnCopy'] } };
      section('PBXBuildFile')[`${embed}_comment`] = `${name} in Embed Watchtivo Engines`;
      copyFiles.push({ value: embed, comment: `${name} in Embed Watchtivo Engines` });
    }
    if (copyFiles.length) target.buildPhases.push({ value: copyID, comment: 'Embed Watchtivo Engines' });
    else { delete section('PBXCopyFilesBuildPhase')[copyID]; delete section('PBXCopyFilesBuildPhase')[`${copyID}_comment`]; }
    return c;
  });
