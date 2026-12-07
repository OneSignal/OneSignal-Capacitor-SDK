require 'json'

package = JSON.parse(File.read(File.join(__dir__, 'package.json')))
# CocoaPods trunk is read-only, so newer OneSignalXCFramework versions ship only via SPM.
onesignal_xcframework_version = '5.8.1'
onesignal_env_flag = ->(name) { ['true', '1'].include?(ENV[name].to_s.strip.downcase) }
onesignal_disable_location = onesignal_env_flag.call('ONESIGNAL_DISABLE_LOCATION')
onesignal_disable_in_app_messages = onesignal_env_flag.call('ONESIGNAL_DISABLE_IN_APP_MESSAGES')

Pod::Spec.new do |s|
  s.name = 'OnesignalCapacitorPlugin'
  s.version = package['version']
  s.summary = 'OneSignal Push Notifications Capacitor Plugin'
  s.license = package['license']
  s.homepage = package['homepage']
  s.author = 'OneSignal'
  s.source = { :git => package['repository']['url'], :tag => s.version.to_s }
  s.source_files = [
    'ios/Sources/OneSignalCapacitorPlugin/**/*.swift',
    'ios/Sources/OSCapacitorLaunchOptions/**/*.{h,m}'
  ]
  s.public_header_files = 'ios/Sources/OSCapacitorLaunchOptions/include/*.h'

  s.ios.deployment_target = '15.0'
  s.swift_version = '5.9'

  s.dependency 'Capacitor'
  if onesignal_disable_location || onesignal_disable_in_app_messages
    s.dependency 'OneSignalXCFramework/OneSignal', onesignal_xcframework_version
    unless onesignal_disable_in_app_messages
      s.dependency 'OneSignalXCFramework/OneSignalInAppMessages', onesignal_xcframework_version
    end
    unless onesignal_disable_location
      s.dependency 'OneSignalXCFramework/OneSignalLocation', onesignal_xcframework_version
    end
  else
    s.dependency 'OneSignalXCFramework', onesignal_xcframework_version
  end
end
