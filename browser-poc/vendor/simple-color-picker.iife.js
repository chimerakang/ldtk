var SimpleColorPicker = (() => {
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __commonJS = (cb, mod) => function __require() {
    try {
      return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
    } catch (e) {
      throw mod = 0, e;
    }
  };

  // node_modules/insert-css/index.js
  var require_insert_css = __commonJS({
    "node_modules/insert-css/index.js"(exports, module) {
      var containers = [];
      var styleElements = [];
      var usage = "insert-css: You need to provide a CSS string. Usage: insertCss(cssString[, options]).";
      function insertCss(css, options) {
        options = options || {};
        if (css === void 0) {
          throw new Error(usage);
        }
        var position = options.prepend === true ? "prepend" : "append";
        var container = options.container !== void 0 ? options.container : document.querySelector("head");
        var containerId = containers.indexOf(container);
        if (containerId === -1) {
          containerId = containers.push(container) - 1;
          styleElements[containerId] = {};
        }
        var styleElement;
        if (styleElements[containerId] !== void 0 && styleElements[containerId][position] !== void 0) {
          styleElement = styleElements[containerId][position];
        } else {
          styleElement = styleElements[containerId][position] = createStyleElement();
          if (position === "prepend") {
            container.insertBefore(styleElement, container.childNodes[0]);
          } else {
            container.appendChild(styleElement);
          }
        }
        if (css.charCodeAt(0) === 65279) {
          css = css.substr(1, css.length);
        }
        if (styleElement.styleSheet) {
          styleElement.styleSheet.cssText += css;
        } else {
          styleElement.textContent += css;
        }
        return styleElement;
      }
      function createStyleElement() {
        var styleElement = document.createElement("style");
        styleElement.setAttribute("type", "text/css");
        return styleElement;
      }
      module.exports = insertCss;
      module.exports.insertCss = insertCss;
    }
  });

  // node_modules/simple-color-picker/dist/simple-color-picker.js
  var require_simple_color_picker = __commonJS({
    "node_modules/simple-color-picker/dist/simple-color-picker.js"(exports, module) {
      var t = require_insert_css();
      function e(t2, e2) {
        for (var i2 = 0; i2 < e2.length; i2++) {
          var o2 = e2[i2];
          o2.enumerable = o2.enumerable || false, o2.configurable = true, "value" in o2 && (o2.writable = true), Object.defineProperty(t2, o2.key, o2);
        }
      }
      function i(t2, i2, o2) {
        return i2 && e(t2.prototype, i2), o2 && e(t2, o2), t2;
      }
      function o(t2) {
        return "number" == typeof t2 && !isNaN(t2);
      }
      function s(t2, e2, i2) {
        return Math.min(Math.max(t2, e2), i2);
      }
      function n(t2) {
        if (0 === t2.type.indexOf("touch")) {
          var e2 = t2.touches[0];
          return { x: e2.clientX, y: e2.clientY };
        }
        return { x: t2.clientX, y: t2.clientY };
      }
      function r(t2) {
        return 1 == t2.length ? "0" + t2 : "" + t2;
      }
      var h = (function() {
        function t2(t3) {
          this._rgba = { r: 0, g: 0, b: 0, a: 1 }, this._hsva = { h: 0, s: 0, v: 0, a: 1 }, this.fromHex(t3);
        }
        var e2 = t2.prototype;
        return e2.fromHex = function(t3) {
          t3 || (t3 = 0), o(t3) ? (this._hexNumber = t3, this._hexString = (function(t4) {
            return "#" + ("00000" + (0 | t4).toString(16)).substr(-6).toUpperCase();
          })(this._hexNumber)) : (this._hexString = t3.toUpperCase(), this._hexNumber = u(this._hexString));
          var e3 = (function(t4) {
            return { r: (t4 >> 16 & 255) / 255, g: (t4 >> 8 & 255) / 255, b: (255 & t4) / 255 };
          })(this._hexNumber), i2 = e3.g, s2 = e3.b;
          this._rgba.r = e3.r, this._rgba.g = i2, this._rgba.b = s2;
          var n2 = (function(t4) {
            var e4, i3 = t4.r, o2 = t4.g, s3 = t4.b, n3 = Math.max(i3, o2, s3), r3 = Math.min(i3, o2, s3), h3 = n3 - r3, u2 = 0 === n3 ? 0 : h3 / n3, a2 = n3;
            if (n3 == r3) e4 = 0;
            else {
              switch (n3) {
                case i3:
                  e4 = (o2 - s3) / h3 + (o2 < s3 ? 6 : 0);
                  break;
                case o2:
                  e4 = (s3 - i3) / h3 + 2;
                  break;
                case s3:
                  e4 = (i3 - o2) / h3 + 4;
              }
              e4 /= 6;
            }
            return { h: e4, s: u2, v: a2 };
          })(this._rgba), r2 = n2.s, h2 = n2.v;
          this._hsva.h = n2.h, this._hsva.s = r2, this._hsva.v = h2, this._updateBrightness();
        }, e2.fromHsv = function(t3) {
          var e3 = t3.s, i2 = t3.v;
          this._hsva.h = t3.h, this._hsva.s = e3, this._hsva.v = i2;
          var o2 = (function(t4) {
            var e4 = t4.h, i3 = t4.s, o3 = t4.v;
            e4 *= 6;
            var s3 = Math.floor(e4), n3 = e4 - s3, r2 = o3 * (1 - i3), h2 = o3 * (1 - n3 * i3), u2 = o3 * (1 - (1 - n3) * i3), a2 = s3 % 6;
            return { r: [o3, h2, r2, r2, u2, o3][a2], g: [u2, o3, o3, h2, r2, r2][a2], b: [r2, r2, u2, o3, o3, h2][a2] };
          })(this._hsva), s2 = o2.g, n2 = o2.b;
          this._rgba.r = o2.r, this._rgba.g = s2, this._rgba.b = n2, this._hexString = (function(t4) {
            var e4 = t4.g, i3 = t4.b;
            return ["#", r(Math.round(255 * t4.r).toString(16)), r(Math.round(255 * e4).toString(16)), r(Math.round(255 * i3).toString(16))].join("").toUpperCase();
          })(this._rgba), this._hexNumber = u(this._hexString), this._updateBrightness();
        }, e2._updateBrightness = function() {
          var t3 = this._rgba;
          this._brightness = (299 * t3.r + 587 * t3.g + 114 * t3.b) / 1e3, this._isDark = this._brightness < 0.5, this._isLight = !this._isDark;
        }, i(t2, [{ key: "rgb", get: function() {
          return this._rgba;
        } }, { key: "hsv", get: function() {
          return this._hsva;
        } }, { key: "hex", get: function() {
          return this._hexNumber;
        } }, { key: "hexString", get: function() {
          return this._hexString;
        } }, { key: "brightness", get: function() {
          return this._brightness;
        } }, { key: "isDark", get: function() {
          return this._isDark;
        } }, { key: "isLight", get: function() {
          return this._isLight;
        } }]), t2;
      })();
      function u(t2) {
        return parseInt(t2.replace("#", ""), 16);
      }
      var a = (function() {
        function t2(t3) {
          var e3 = this;
          void 0 === t3 && (t3 = {}), this._widthUnits = "px", this._heightUnits = "px", this._huePosition = 0, this._hueHeight = 0, this._maxHue = 0, this._inputIsNumber = false, this._saturationWidth = 0, this._isChoosing = false, this._callbacks = [], this.width = 0, this.height = 0, this.hue = 0, this.position = { x: 0, y: 0 }, this.color = new h(0), this.backgroundColor = new h(0), this.hueColor = new h(0), this._onSaturationMouseDown = function(t4) {
            var i2 = e3.$saturation.getBoundingClientRect(), o2 = n(t4), s2 = o2.x, r2 = o2.y;
            e3._isChoosing = true, e3._moveSelectorTo(s2 - i2.left, r2 - i2.top), e3._updateColorFromPosition(), e3._window.addEventListener("mouseup", e3._onSaturationMouseUp), e3._window.addEventListener("touchend", e3._onSaturationMouseUp), e3._window.addEventListener("mousemove", e3._onSaturationMouseMove), e3._window.addEventListener("touchmove", e3._onSaturationMouseMove), t4.preventDefault();
          }, this._onSaturationMouseMove = function(t4) {
            var i2 = e3.$saturation.getBoundingClientRect(), o2 = n(t4);
            e3._moveSelectorTo(o2.x - i2.left, o2.y - i2.top), e3._updateColorFromPosition();
          }, this._onSaturationMouseUp = function() {
            e3._isChoosing = false, e3._window.removeEventListener("mouseup", e3._onSaturationMouseUp), e3._window.removeEventListener("touchend", e3._onSaturationMouseUp), e3._window.removeEventListener("mousemove", e3._onSaturationMouseMove), e3._window.removeEventListener("touchmove", e3._onSaturationMouseMove);
          }, this._onHueMouseDown = function(t4) {
            var i2 = e3.$hue.getBoundingClientRect(), o2 = n(t4).y;
            e3._isChoosing = true, e3._moveHueTo(o2 - i2.top), e3._updateHueFromPosition(), e3._window.addEventListener("mouseup", e3._onHueMouseUp), e3._window.addEventListener("touchend", e3._onHueMouseUp), e3._window.addEventListener("mousemove", e3._onHueMouseMove), e3._window.addEventListener("touchmove", e3._onHueMouseMove), t4.preventDefault();
          }, this._onHueMouseMove = function(t4) {
            var i2 = e3.$hue.getBoundingClientRect(), o2 = n(t4);
            e3._moveHueTo(o2.y - i2.top), e3._updateHueFromPosition();
          }, this._onHueMouseUp = function() {
            e3._isChoosing = false, e3._window.removeEventListener("mouseup", e3._onHueMouseUp), e3._window.removeEventListener("touchend", e3._onHueMouseUp), e3._window.removeEventListener("mousemove", e3._onHueMouseMove), e3._window.removeEventListener("touchmove", e3._onHueMouseMove);
          }, this._window = t3.window || window, this._document = this._window.document, this.$el = this._document.createElement("div"), this.$el.className = "Scp", this.$el.innerHTML = '\n      <div class="Scp-saturation">\n        <div class="Scp-brightness"></div>\n        <div class="Scp-sbSelector"></div>\n      </div>\n      <div class="Scp-hue">\n        <div class="Scp-hSelector"></div>\n      </div>\n    ', this.$saturation = this.$el.querySelector(".Scp-saturation"), this.$hue = this.$el.querySelector(".Scp-hue"), this.$sbSelector = this.$el.querySelector(".Scp-sbSelector"), this.$hSelector = this.$el.querySelector(".Scp-hSelector"), this.$saturation.addEventListener("mousedown", this._onSaturationMouseDown), this.$saturation.addEventListener("touchstart", this._onSaturationMouseDown), this.$hue.addEventListener("mousedown", this._onHueMouseDown), this.$hue.addEventListener("touchstart", this._onHueMouseDown), t3.el && this.appendTo(t3.el), t3.background && this.setBackgroundColor(t3.background), t3.widthUnits && (this._widthUnits = t3.widthUnits), t3.heightUnits && (this._heightUnits = t3.heightUnits), this.setSize(t3.width || 175, t3.height || 150), this.setColor(t3.color);
        }
        var e2 = t2.prototype;
        return e2.appendTo = function(t3) {
          return "string" == typeof t3 ? document.querySelector(t3).appendChild(this.$el) : t3.appendChild(this.$el), this;
        }, e2.remove = function() {
          this._callbacks = [], this._onSaturationMouseUp(), this._onHueMouseUp(), this.$saturation.removeEventListener("mousedown", this._onSaturationMouseDown), this.$saturation.removeEventListener("touchstart", this._onSaturationMouseDown), this.$hue.removeEventListener("mousedown", this._onHueMouseDown), this.$hue.removeEventListener("touchstart", this._onHueMouseDown), this.$el.parentNode && this.$el.parentNode.removeChild(this.$el);
        }, e2.setColor = function(t3) {
          this._inputIsNumber = o(t3), this.color.fromHex(t3);
          var e3 = this.color.hsv, i2 = e3.h, s2 = e3.s, n2 = e3.v;
          return isNaN(i2) || (this.hue = i2), this._moveSelectorTo(this._saturationWidth * s2, (1 - n2) * this._hueHeight), this._moveHueTo((1 - this.hue) * this._hueHeight), this._updateHue(), this;
        }, e2.setSize = function(t3, e3) {
          return this.width = t3, this.height = e3, this.$el.style.width = this.width + this._widthUnits, this.$el.style.height = this.height + this._heightUnits, this._saturationWidth = this.width - 25, this.$saturation.style.width = this._saturationWidth + "px", this._hueHeight = this.height, this._maxHue = this._hueHeight - 2, this;
        }, e2.setBackgroundColor = function(t3) {
          return this.backgroundColor.fromHex(t3), this.$el.style.padding = "5px", this.$el.style.background = this.backgroundColor.hexString, this;
        }, e2.setNoBackground = function() {
          return this.$el.style.padding = "0px", this.$el.style.background = "none", this;
        }, e2.onChange = function(t3) {
          return this._callbacks.indexOf(t3) < 0 && (this._callbacks.push(t3), t3(this.getHexString())), this;
        }, e2.getColor = function() {
          return this._inputIsNumber ? this.getHexNumber() : this.getHexString();
        }, e2.getHexString = function() {
          return this.color.hexString.toUpperCase();
        }, e2.getHexNumber = function() {
          return this.color.hex;
        }, e2.getRGB = function() {
          return this.color.rgb;
        }, e2.getHSV = function() {
          return this.color.hsv;
        }, e2.isDark = function() {
          return this.color.isDark;
        }, e2.isLight = function() {
          return this.color.isLight;
        }, e2._moveSelectorTo = function(t3, e3) {
          this.position.x = s(t3, 0, this._saturationWidth), this.position.y = s(e3, 0, this._hueHeight), this.$sbSelector.style.transform = "translate(" + this.position.x + "px, " + this.position.y + "px)";
        }, e2._updateColorFromPosition = function() {
          this.color.fromHsv({ h: this.hue, s: this.position.x / this._saturationWidth, v: 1 - this.position.y / this._hueHeight }), this._updateColor();
        }, e2._moveHueTo = function(t3) {
          this._huePosition = s(t3, 0, this._maxHue), this.$hSelector.style.transform = "translateY(" + this._huePosition + "px)";
        }, e2._updateHueFromPosition = function() {
          var t3 = this.getHSV();
          this.hue = 1 - this._huePosition / this._maxHue, this.color.fromHsv({ h: this.hue, s: t3.s, v: t3.v }), this._updateHue();
        }, e2._updateHue = function() {
          this.hueColor.fromHsv({ h: this.hue, s: 1, v: 1 }), this.$saturation.style.background = "linear-gradient(to right, #fff, " + this.hueColor.hexString + ")", this._updateColor();
        }, e2._updateColor = function() {
          this.$sbSelector.style.background = this.getHexString(), this.$sbSelector.style.borderColor = this.isDark() ? "#fff" : "#000", this._triggerChange();
        }, e2._triggerChange = function() {
          var t3 = this;
          this._callbacks.forEach(function(e3) {
            return e3(t3.getHexString());
          });
        }, i(t2, [{ key: "isChoosing", get: function() {
          return this._isChoosing;
        } }]), t2;
      })();
      t.insertCss(".Scp{-webkit-user-select:none;-moz-user-select:none;-ms-user-select:none;user-select:none;position:relative}.Scp-saturation{position:relative;height:100%;background:linear-gradient(90deg,#fff,red);float:left;margin-right:5px}.Scp-brightness{width:100%;height:100%;background:linear-gradient(hsla(0,0%,100%,0),#000)}.Scp-sbSelector{border:2px solid #fff;position:absolute;width:14px;height:14px;background:#fff;border-radius:10px;top:-7px;left:-7px;box-sizing:border-box;z-index:10}.Scp-hue{width:20px;height:100%;position:relative;float:left;background:linear-gradient(red,#f0f 17%,#00f 34%,#0ff 50%,#0f0 67%,#ff0 84%,red)}.Scp-hSelector{position:absolute;background:#fff;border-bottom:1px solid #000;right:-3px;width:10px;height:2px}"), module.exports = a;
    }
  });
  return require_simple_color_picker();
})();
