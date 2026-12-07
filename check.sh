echo "=== KEYSTORE ==="
keytool -list -keystore paruu.keystore -storepass android 2>&1 | grep -i -E "sha|error|exception"
APK=$(find ~/storage/shared -name app-debug.apk 2>/dev/null | head -n 1)
echo "=== APK FILE ==="
echo "$APK"
echo "=== APK SIGNATURE ==="
keytool -printcert -jarfile "$APK" 2>&1 | grep -i -E "sha256|error|exception"
echo "=== APK VERSION ==="
aapt dump badging "$APK" 2>&1 | head -n 1
