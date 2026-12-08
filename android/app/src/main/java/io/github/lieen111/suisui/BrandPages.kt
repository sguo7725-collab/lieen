package io.github.lieen111.suisui

import android.app.Activity
import android.app.AppOpsManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Process
import android.provider.Settings

/**
 * 1.25: phone-maker settings pages. Users found "打开权限页" landed on a page without 锁屏显示 (HyperOS
 * "特殊应用权限"), so each brand now gets the page that actually holds the switches, tried in order,
 * falling back to the app's own settings page. Pages are private to each maker and change between versions,
 * which is why every entry is only a try.
 */
object BrandPages {
    private val brand get() = (Build.MANUFACTURER ?: "").lowercase()

    private fun comp(pkg: String, cls: String) = Intent().setComponent(ComponentName(pkg, cls))

    /** 锁屏显示 / 后台弹出界面 */
    fun openLockPermissions(a: Activity) {
        val pkg = a.packageName
        val tries = when {
            brand.contains("xiaomi") || brand.contains("redmi") || brand.contains("poco") -> listOf(
                comp("com.miui.securitycenter", "com.miui.permcenter.permissions.PermissionsEditorActivity").putExtra("extra_pkgname", pkg),
                comp("com.miui.securitycenter", "com.miui.permcenter.permissions.AppPermissionsEditorActivity").putExtra("extra_pkgname", pkg),
                Intent("miui.intent.action.APP_PERM_EDITOR").putExtra("extra_pkgname", pkg)
            )
            brand.contains("vivo") || brand.contains("iqoo") -> listOf(
                comp("com.vivo.permissionmanager", "com.vivo.permissionmanager.activity.SoftPermissionDetailActivity").putExtra("packagename", pkg),
                comp("com.iqoo.secure", "com.iqoo.secure.safecenter.permission.SoftPermissionDetailActivity").putExtra("packagename", pkg)
            )
            brand.contains("oppo") || brand.contains("realme") || brand.contains("oneplus") -> listOf(
                comp("com.coloros.securitypermission", "com.coloros.securitypermission.permission.PermissionAppAllPermissionActivity").putExtra("packageName", pkg)
            )
            brand.contains("huawei") || brand.contains("honor") -> listOf(
                comp("com.huawei.systemmanager", "com.huawei.permissionmanager.ui.MainActivity")
            )
            else -> emptyList()
        }
        open(a, tries)
    }

    /** 自启动 */
    fun openAutoStart(a: Activity) {
        val tries = when {
            brand.contains("xiaomi") || brand.contains("redmi") || brand.contains("poco") -> listOf(
                comp("com.miui.securitycenter", "com.miui.permcenter.autostart.AutoStartManagementActivity")
            )
            brand.contains("vivo") || brand.contains("iqoo") -> listOf(
                comp("com.vivo.permissionmanager", "com.vivo.permissionmanager.activity.BgStartUpManagerActivity"),
                comp("com.iqoo.secure", "com.iqoo.secure.ui.phoneoptimize.BgStartUpManager")
            )
            brand.contains("oppo") || brand.contains("realme") || brand.contains("oneplus") -> listOf(
                comp("com.coloros.safecenter", "com.coloros.safecenter.startupapp.StartupAppListActivity"),
                comp("com.coloros.safecenter", "com.coloros.safecenter.permission.startup.StartupAppListActivity"),
                comp("com.oplus.battery", "com.oplus.startupapp.view.StartupAppListActivity")
            )
            brand.contains("huawei") || brand.contains("honor") -> listOf(
                comp("com.huawei.systemmanager", "com.huawei.systemmanager.startupmgr.ui.StartupNormalAppListActivity"),
                comp("com.hihonor.systemmanager", "com.hihonor.systemmanager.startupmgr.ui.StartupNormalAppListActivity")
            )
            else -> emptyList()
        }
        open(a, tries)
    }

    private fun open(a: Activity, tries: List<Intent>) {
        for (i in tries) if (runCatching { a.startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }.isSuccess) return
        runCatching { a.startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${a.packageName}"))) }
    }

    /**
     * MIUI/HyperOS keep 锁屏显示 (op 10020) and 后台弹出界面 (op 10021) as private app-ops. Returns true/false
     * when they can be read, or null on other phones / when the check is not available, so the guide can show
     * a tick instead of asking the user to guess.
     */
    fun miuiOp(ctx: Context, op: Int): Boolean? {
        if (!(brand.contains("xiaomi") || brand.contains("redmi") || brand.contains("poco"))) return null
        return runCatching {
            val ops = ctx.getSystemService(AppOpsManager::class.java)
            val m = AppOpsManager::class.java.getMethod("checkOpNoThrow", Int::class.javaPrimitiveType, Int::class.javaPrimitiveType, String::class.java)
            (m.invoke(ops, op, Process.myUid(), ctx.packageName) as Int) == AppOpsManager.MODE_ALLOWED
        }.getOrNull()
    }
}
