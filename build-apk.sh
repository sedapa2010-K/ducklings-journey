#!/usr/bin/env bash
# =====================================================================
# Duckling's Journey - 안드로이드 빌드
# 사용법 (Git Bash):
#   bash build-apk.sh            → 테스트용 디버그 APK      dist/DucklingsJourney.apk  (모든 레벨·레이스가 열려 있음)
#   bash build-apk.sh release    → 플레이 스토어용 서명 AAB  dist/DucklingsJourney.aab
#     버전 올리기:  VERSION_CODE=2 VERSION_NAME=1.1 bash build-apk.sh release
#     (플레이 스토어에 새로 올릴 때마다 VERSION_CODE 를 1씩 올려야 함)
#
# 빌드 도구 위치 (한 번 설치해 둔 것):
#   JDK           C:\Users\leejj\android-build\jdk   (JDK21 폴더가 있으면 그걸 씀: Capacitor 8 은 JDK 21 필요)
#   Android SDK   C:\Users\leejj\android-build\sdk
#   앱 프로젝트    C:\Users\leejj\android-build\ducksway-app   (OneDrive 한글 경로 문제를 피해 영문 경로에서 빌드)
#
# 출시용 서명 키 (저장소에 절대 넣지 말 것 · 잃어버리면 앱 업데이트 불가 → 따로 백업):
#   C:\Users\leejj\android-build\upload-keystore.jks
#   C:\Users\leejj\android-build\keystore.properties   (storeFile / storePassword / keyAlias / keyPassword)
#
# 📺 광고 (AdMob 전면 광고) ID: C:\Users\leejj\android-build\admob.properties
#   appId=ca-app-pub-XXXXXXXXXXXXXXXX~YYYYYYYYYY          (AdMob 앱 ID: 물결 ~ 이 들어간 것)
#   interstitialId=ca-app-pub-XXXXXXXXXXXXXXXX/ZZZZZZZZZZ (전면 광고 단위 ID: 빗금 / 이 들어간 것)
#   rewardedId=ca-app-pub-XXXXXXXXXXXXXXXX/WWWWWWWWWW     (보상형 광고 단위 ID: '광고 보고 이어하기' · 없으면 그 버튼만 안 나옴)
#   childDirected=true                                     (어린이 대상 광고 설정 · 기본 true)
#   테스트 APK 는 이 파일과 상관없이 항상 Google 테스트 광고를 씀 (실제 광고를 직접 누르면 계정 정지 위험).
#   출시용 AAB 는 이 파일이 없으면 빌드를 멈춤.
# =====================================================================
set -euo pipefail

MODE="${1:-debug}"
SRC="$(cd "$(dirname "$0")" && pwd)"
TOOLS="/c/Users/leejj/android-build"
APP="$TOOLS/ducksway-app"
if [ -d "$TOOLS/jdk21" ]; then export JAVA_HOME="$TOOLS/jdk21"; else export JAVA_HOME="$TOOLS/jdk"; fi
export ANDROID_HOME="$TOOLS/sdk"
export ANDROID_SDK_ROOT="$ANDROID_HOME"
export PATH="$JAVA_HOME/bin:$PATH"

if [ "$MODE" = "release" ] && [ ! -f "$TOOLS/keystore.properties" ]; then
  cat <<EOF
❌ 출시용 서명 키가 없어요. 아래를 한 번만 직접 실행해서 만들어 주세요 (비밀번호는 직접 정하고 꼭 기억/보관):

  "$JAVA_HOME/bin/keytool" -genkeypair -v -keystore "$TOOLS/upload-keystore.jks" -alias upload -keyalg RSA -keysize 2048 -validity 10000

그다음 $TOOLS/keystore.properties 파일을 아래 내용으로 만들기:
  storeFile=C:/Users/leejj/android-build/upload-keystore.jks
  storePassword=(정한 비밀번호)
  keyAlias=upload
  keyPassword=(정한 비밀번호)
EOF
  exit 1
fi

# 📺 AdMob ID 읽기 (테스트 APK = Google 테스트 광고 ID)
ADMOB_PROPS="$TOOLS/admob.properties"
prop() { { grep -E "^$1=" "$ADMOB_PROPS" 2>/dev/null || true; } | head -1 | cut -d= -f2- | tr -d '\r ' ; }   # (파일이 없어도 멈추지 않게)
ADMOB_CHILD="$(prop childDirected)"; [ -z "$ADMOB_CHILD" ] && ADMOB_CHILD=true
if [ "$MODE" = "release" ]; then
  ADMOB_APP="$(prop appId)"; ADMOB_INTER="$(prop interstitialId)"; ADMOB_REWARD="$(prop rewardedId)"; ADMOB_TEST=false
  [ -z "$ADMOB_REWARD" ] && echo "⚠️  rewardedId 가 없어서 '광고 보고 이어하기' 버튼은 빠져요 ($ADMOB_PROPS)"
  if [ -z "$ADMOB_APP" ] || [ -z "$ADMOB_INTER" ]; then
    echo "❌ 광고 ID가 없어요. $ADMOB_PROPS 파일에 appId= 와 interstitialId= 를 적어 주세요 (AdMob 콘솔 → 앱 → 앱 설정 / 광고 단위)."
    exit 1
  fi
else
  ADMOB_APP="ca-app-pub-3940256099942544~3347511713"; ADMOB_INTER="ca-app-pub-3940256099942544/1033173712"; ADMOB_REWARD="ca-app-pub-3940256099942544/5224354917"; ADMOB_TEST=true
fi

echo "1) 게임 파일을 앱 프로젝트로 복사"
rm -rf "$APP/www" && mkdir -p "$APP/www"
cp "$SRC/index.html" "$APP/www/"
cp -r "$SRC/css" "$SRC/js" "$SRC/fonts" "$APP/www/"
if [ "$MODE" != "release" ]; then   # 🧪 테스트용 APK 에만: 모든 레벨·레이스가 처음부터 열려 있음 (스토어용 AAB 에는 안 들어감)
  echo 'window.DUCK_TEST_BUILD = true;   // build-apk.sh 가 테스트 APK 에만 넣는 파일' > "$APP/www/js/test-build.js"
  sed -i 's#<script src="js/i18n.js"></script>#<script src="js/test-build.js"></script><script src="js/i18n.js"></script>#' "$APP/www/index.html"
  echo "   (테스트 APK: 모든 레벨·레이스 열림)"
fi
# 📺 광고 설정 파일 (game.js 가 window.DUCK_ADS 로 읽음)
echo "window.DUCK_ADS = { interstitial: '$ADMOB_INTER', rewarded: '$ADMOB_REWARD', testing: $ADMOB_TEST, childDirected: $ADMOB_CHILD };   // build-apk.sh 가 만듦" > "$APP/www/js/ads-config.js"
sed -i 's#<script src="js/i18n.js"></script>#<script src="js/ads-config.js"></script><script src="js/i18n.js"></script>#' "$APP/www/index.html"

cd "$APP"
if [ ! -d android ]; then
  echo "2) 안드로이드 프로젝트 처음 만들기"
  npx cap add android
fi
# 📺 AdMob 플러그인 (Capacitor 8 용 8.x · cap sync 가 알아서 등록)
[ -d node_modules/@capacitor-community/admob ] || npm install @capacitor-community/admob@^8.5.1 --save
echo "3) 앱 프로젝트에 반영 (cap sync) + 아이콘·시작 화면·세로 고정"
npx cap sync android
RES="$APP/android/app/src/main/res"
node "$SRC/tools/make-icons.js" "$RES"
find "$RES" -name "splash.png" -delete
mkdir -p "$RES/drawable"
cat > "$RES/drawable/splash.xml" <<'EOF'
<?xml version="1.0" encoding="utf-8"?>
<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
    <item android:drawable="@color/splash_bg" />
    <item><bitmap android:gravity="center" android:src="@drawable/splash_icon" /></item>
</layer-list>
EOF
printf '<?xml version="1.0" encoding="utf-8"?>\n<resources><color name="splash_bg">#BFE6FF</color></resources>\n' > "$RES/values/splash_colors.xml"
sed -i 's/#FFFFFF/#BFE6FF/' "$RES/values/ic_launcher_background.xml"
# 적응형 아이콘: 뒷면 = 수로 풍경 그림, 앞면 = 헤엄치는 오리
for f in ic_launcher ic_launcher_round; do
  cat > "$RES/mipmap-anydpi-v26/$f.xml" <<'EOF'
<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@mipmap/ic_launcher_background"/>
    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
</adaptive-icon>
EOF
done
MAN="$APP/android/app/src/main/AndroidManifest.xml"
grep -q 'screenOrientation' "$MAN" || sed -i 's|            android:launchMode="singleTask"|            android:launchMode="singleTask"\n            android:screenOrientation="portrait"|' "$MAN"
# 세로 고정은 '세로 화면 필수' 하드웨어 기능으로 여겨져 가로 고정 기기(크롬북·일부 태블릿)에서 설치가 막힘
# (플레이 콘솔: '필수 하드웨어 기능 선언으로 인해 앱의 사용 가능 여부가 제한됨') → 필수 아님으로 선언
grep -q 'android.hardware.screen.portrait' "$MAN" || sed -i 's#</manifest>#    <uses-feature android:name="android.hardware.screen.portrait" android:required="false" />\n</manifest>#' "$MAN"
# 🇰🇷 한국어 폰에서는 홈 화면 앱 이름을 '오리의모험'으로
mkdir -p "$RES/values-ko"
cat > "$RES/values-ko/strings.xml" <<'EOF'
<?xml version="1.0" encoding="utf-8"?>
<resources>
    <string name="app_name">오리의모험</string>
    <string name="title_activity_main">오리의모험</string>
</resources>
EOF
# 📱 게임 중 화면 꺼짐 방지: 작은 네이티브 플러그인 (JS 에서 Capacitor.Plugins.KeepAwake.set({ on }))
JAVA="$APP/android/app/src/main/java/com/ducksway/ducklingsjourney"
cat > "$JAVA/KeepAwakePlugin.java" <<'EOF'
package com.ducksway.ducklingsjourney;

import android.view.WindowManager;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "KeepAwake")
public class KeepAwakePlugin extends Plugin {
    @PluginMethod
    public void set(PluginCall call) {
        final boolean on = Boolean.TRUE.equals(call.getBoolean("on", false));
        getActivity().runOnUiThread(() -> {
            if (on) getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        });
        call.resolve();
    }
}
EOF
# 📳 진동: 작은 네이티브 플러그인 (JS 에서 Capacitor.Plugins.Buzz.vibrate({ ms, amp })). 천적에게 맞을 때·점프 착지 때
cat > "$JAVA/BuzzPlugin.java" <<'EOF'
package com.ducksway.ducklingsjourney;

import android.content.Context;
import android.os.Build;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "Buzz")
public class BuzzPlugin extends Plugin {
    @PluginMethod
    public void vibrate(PluginCall call) {
        int ms = Math.max(1, Math.min(1000, call.getInt("ms", 30)));
        int amp = call.getInt("amp", -1);
        try {
            Vibrator v;
            if (Build.VERSION.SDK_INT >= 31) {
                VibratorManager vm = (VibratorManager) getContext().getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
                v = vm != null ? vm.getDefaultVibrator() : null;
            } else {
                v = (Vibrator) getContext().getSystemService(Context.VIBRATOR_SERVICE);
            }
            if (v != null && v.hasVibrator()) {
                if (Build.VERSION.SDK_INT >= 26) v.vibrate(VibrationEffect.createOneShot(ms, amp > 0 ? Math.min(255, amp) : VibrationEffect.DEFAULT_AMPLITUDE));
                else v.vibrate(ms);
            }
        } catch (Exception e) { }
        call.resolve();
    }
}
EOF
cat > "$JAVA/MainActivity.java" <<'EOF'
package com.ducksway.ducklingsjourney;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(KeepAwakePlugin.class);
        registerPlugin(BuzzPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
EOF
# 🌐 광고를 받아 오려면 인터넷 권한이 필요 (예전엔 오프라인 게임이라 뺐음: 게임 자체는 여전히 인터넷 없이 됨)
grep -q 'android.permission.INTERNET' "$MAN" || sed -i 's#</manifest>#    <uses-permission android:name="android.permission.INTERNET" />\n</manifest>#' "$MAN"
# 📺 AdMob 앱 ID (매번 새로 씀: 테스트 APK ↔ 출시용 AAB 가 서로 다른 ID)
grep -q 'com.google.android.gms.ads.APPLICATION_ID' "$MAN" || sed -i 's#</application>#    <meta-data android:name="com.google.android.gms.ads.APPLICATION_ID" android:value="@string/admob_app_id" />\n    </application>#' "$MAN"
printf '<?xml version="1.0" encoding="utf-8"?>\n<resources><string name="admob_app_id" translatable="false">%s</string></resources>\n' "$ADMOB_APP" > "$RES/values/admob.xml"
# 👶 어린이도 하는 게임 (가족 정책): 광고 SDK 가 자동으로 넣는 광고 ID·광고 서비스 권한을 뺌
#    (Play Console '광고 ID' 신고는 '사용 안 함' · childDirected=false 로 바꿔도 이건 그대로 둠)
grep -q 'xmlns:tools=' "$MAN" || sed -i 's#<manifest xmlns:android="http://schemas.android.com/apk/res/android"#<manifest xmlns:android="http://schemas.android.com/apk/res/android" xmlns:tools="http://schemas.android.com/tools"#' "$MAN"
for PERM in com.google.android.gms.permission.AD_ID android.permission.ACCESS_ADSERVICES_AD_ID android.permission.ACCESS_ADSERVICES_ATTRIBUTION android.permission.ACCESS_ADSERVICES_TOPICS; do
  grep -q "$PERM\" tools:node=\"remove\"" "$MAN" || sed -i "s#</manifest>#    <uses-permission android:name=\"$PERM\" tools:node=\"remove\" />\n</manifest>#" "$MAN"
done
# 📳 진동 권한 (위험 권한 아님: 설치할 때 따로 묻지 않음)
grep -q 'android.permission.VIBRATE' "$MAN" || sed -i 's#</manifest>#    <uses-permission android:name="android.permission.VIBRATE" />\n</manifest>#' "$MAN"

# 🔏 출시용 서명 설정 (keystore.properties 가 있을 때만 적용, 한 번만 추가)
GR="$APP/android/app/build.gradle"
if ! grep -q 'ducksway-release-signing' "$GR"; then
  cat >> "$GR" <<'EOF'

// ducksway-release-signing: android-build/keystore.properties 로 출시용 서명 (키는 저장소 밖에 보관)
def ksProps = rootProject.file('../../keystore.properties')
if (ksProps.exists()) {
    def kp = new Properties()
    ksProps.withInputStream { kp.load(it) }
    android.signingConfigs { release { storeFile file(kp['storeFile']); storePassword kp['storePassword']; keyAlias kp['keyAlias']; keyPassword kp['keyPassword'] } }
    android.buildTypes.release.signingConfig android.signingConfigs.release
}
EOF
fi
if [ -n "${VERSION_CODE:-}" ]; then sed -i "s/versionCode [0-9]*/versionCode $VERSION_CODE/" "$GR"; fi
if [ -n "${VERSION_NAME:-}" ]; then sed -i "s/versionName \"[^\"]*\"/versionName \"$VERSION_NAME\"/" "$GR"; fi

echo "4) 빌드 (처음엔 Gradle 내려받느라 몇 분 걸림)"
echo "sdk.dir=C\\:\\\\Users\\\\leejj\\\\android-build\\\\sdk" > android/local.properties
cd android
mkdir -p "$SRC/dist"
if [ "$MODE" = "release" ]; then
  ./gradlew.bat bundleRelease --no-daemon -q
  cp app/build/outputs/bundle/release/app-release.aab "$SRC/dist/DucklingsJourney.aab"
  echo "완료: $SRC/dist/DucklingsJourney.aab  (플레이 콘솔에 올리는 파일)"
else
  ./gradlew.bat assembleDebug --no-daemon -q
  cp app/build/outputs/apk/debug/app-debug.apk "$SRC/dist/DucklingsJourney.apk"
  echo "완료: $SRC/dist/DucklingsJourney.apk  (테스트용, 스토어에는 못 올림)"
fi
grep -E 'versionCode|versionName' app/build.gradle | sed 's/^ */   /'
