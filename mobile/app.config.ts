import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import type { ConfigContext, ExpoConfig } from "expo/config";

const APP_VARIANTS = ["development", "production"] as const;

type AppVariant = (typeof APP_VARIANTS)[number];

type AppIdentity = {
  appName: string;
  appScheme: string;
  appId: string;
};

const IDENTITIES: Record<AppVariant, AppIdentity> = {
  development: {
    appName: "Fintrack (DEV)",
    appScheme: "fintrack-dev",
    appId: "com.luk3mn.mobile.dev",
  },
  production: {
    appName: "Fintrack",
    appScheme: "fintrack",
    appId: "com.luk3mn.mobile",
  },
};

function resolveAppVariant(): AppVariant {
  const value = process.env.APP_VARIANT;

  if (value) {
    if (!(APP_VARIANTS as readonly string[]).includes(value)) {
      throw new Error(
        `Invalid APP_VARIANT "${value}". Expected one of: ${APP_VARIANTS.join(", ")}.`,
      );
    }

    return value as AppVariant;
  }

  // `expo run:android` loads the environment with the mode derived from the
  // Gradle build type: debug -> development, release -> production. Everything
  // else (prebuild, start, EAS defaults) falls back to the DEV app.
  return process.env.NODE_ENV === "production" ? "production" : "development";
}

function readFile(path: string): string | null {
  try {
    return readFileSync(path, "utf8");
  } catch {
    return null;
  }
}

function writeFileIfChanged(path: string, current: string, next: string) {
  if (current !== next) {
    writeFileSync(path, next);
  }
}

/**
 * `expo run:android` builds both debug and release from the same generated
 * `android/` folder, and Expo resolves the app id and deep link scheme from the
 * native files before Gradle runs. Keep those generated files in sync with the
 * variant of the current command so that:
 *
 *   npx expo run:android                     -> Fintrack (DEV) / .dev
 *   npx expo run:android --variant release   -> Fintrack / production
 *
 * Only the `applicationId` changes between variants. The Gradle `namespace`,
 * the generated Kotlin package, and the relative `.MainActivity` /
 * `.MainApplication` names in the manifest are left untouched: they are
 * documented as relative by Expo (`getMainActivity` requires `.MainActivity`)
 * and rewriting them breaks the next `expo prebuild`.
 *
 * Only the gitignored `android/` output is touched; it can be regenerated from
 * this config with `npx expo prebuild --clean` at any time.
 */
function syncAndroidIdentity(identity: AppIdentity) {
  const args = process.argv.slice(2).filter((arg) => !arg.startsWith("-"));
  const [command, subcommand] = args;
  const isAndroidRun =
    command === "run:android" ||
    (command === "run" && subcommand === "android");
  const isStart = command === "start";

  if (!isAndroidRun && !isStart) return;

  const androidRoot = join(__dirname, "android");
  const buildGradlePath = join(androidRoot, "app", "build.gradle");
  const buildGradle = readFile(buildGradlePath);

  if (!buildGradle || !/^\s*applicationId\s/m.test(buildGradle)) return;

  const manifestPath = join(
    androidRoot,
    "app",
    "src",
    "main",
    "AndroidManifest.xml",
  );
  const manifest = readFile(manifestPath);

  // During `expo prebuild` the template is copied before the plugins run, so
  // the manifest has no Expo scheme yet. Do not touch the native project while
  // it is being generated: prebuild itself writes the correct identity.
  if (!manifest || !/android:scheme="fintrack(?:-dev)?"/.test(manifest)) {
    return;
  }

  writeFileIfChanged(
    buildGradlePath,
    buildGradle,
    buildGradle.replace(
      /(applicationId\s+)(['"])[^'"]+\2/g,
      `$1$2${identity.appId}$2`,
    ),
  );

  const stringsPath = join(
    androidRoot,
    "app",
    "src",
    "main",
    "res",
    "values",
    "strings.xml",
  );
  const strings = readFile(stringsPath);

  if (strings) {
    writeFileIfChanged(
      stringsPath,
      strings,
      strings.replace(
        /(<string name="app_name">)[^<]*(<\/string>)/,
        `$1${identity.appName}$2`,
      ),
    );
  }

  writeFileIfChanged(
    manifestPath,
    manifest,
    manifest
      // Repair manifests written by older versions of this config that used
      // fully-qualified names. Expo expects the relative form.
      .replace(
        /(android:name=")[^"]*\.MainApplication(")/,
        `$1.MainApplication$2`,
      )
      .replace(/(android:name=")[^"]*\.MainActivity(")/, `$1.MainActivity$2`)
      .replace(
        /(android:scheme=")fintrack(?:-dev)?(")/g,
        `$1${identity.appScheme}$2`,
      ),
  );
}

export default ({ config }: ConfigContext): ExpoConfig => {
  const appVariant = resolveAppVariant();
  const identity = IDENTITIES[appVariant];

  syncAndroidIdentity(identity);

  return {
    name: identity.appName,
    slug: "fintrack",
    version: "1.0.0",
    orientation: "portrait",
    icon: "./assets/images/icon.png",
    scheme: identity.appScheme,
    userInterfaceStyle: "automatic",
    ios: {
      icon: "./assets/images/icon.png",
      bundleIdentifier: identity.appId,
    },
    android: {
      adaptiveIcon: {
        backgroundColor: "#131320",
        foregroundImage: "./assets/images/android-icon-foreground.png",
        backgroundImage: "./assets/images/android-icon-background.png",
        monochromeImage: "./assets/images/android-icon-monochrome.png",
      },
      predictiveBackGestureEnabled: false,
      package: identity.appId,
    },
    web: {
      output: "server",
      favicon: "./assets/images/favicon.png",
    },
    plugins: [
      "expo-router",
      [
        "expo-splash-screen",
        {
          backgroundColor: "#ffffff",
          image: "./assets/images/splash-icon.png",
          imageWidth: 76,
          dark: {
            backgroundColor: "#0d0d17",
            image: "./assets/images/splash-icon.png",
            imageWidth: 76,
          },
        },
      ],
      "expo-secure-store",
      "expo-web-browser",
      [
        "expo-camera",
        {
          cameraPermission:
            "Permita que o Fintrack use a câmera para ler o QR code do cupom fiscal.",
          recordAudioAndroid: false,
          barcodeScannerEnabled: true,
        },
      ],
    ],
    experiments: {
      typedRoutes: true,
      reactCompiler: true,
    },
    extra: {
      ...config.extra,
      appVariant,
    },
  };
};
