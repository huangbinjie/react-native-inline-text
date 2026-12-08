require "json"

package = JSON.parse(File.read(File.join(__dir__, "package.json")))

Pod::Spec.new do |s|
  s.name = "ReactNativeInlineText"
  s.version = package["version"]
  s.summary = package["description"]
  s.license = { :type => package["license"], :file => "LICENSE" }
  s.homepage = "https://github.com/huangbinjie/react-native-inline-text"
  s.authors = "huangbinjie"
  s.platforms = { :ios => min_ios_version_supported }
  s.source = { :git => "#{s.homepage}.git", :tag => "v#{s.version}" }
  s.source_files = "ios/**/*.{h,m,mm}"
  s.frameworks = "CoreText"
  install_modules_dependencies(s)
end
