package com.seedjido.golemlab.mixin;

import java.util.function.BooleanSupplier;

import com.seedjido.golemlab.Recorder;

import net.minecraft.server.level.ServerLevel;
import net.minecraft.world.entity.Entity;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(ServerLevel.class)
public abstract class ServerLevelMixin {
	@Inject(method = "tick", at = @At("HEAD"))
	private void golemlab$tickHead(BooleanSupplier haveTime, CallbackInfo ci) {
		Recorder.levelTickStart((ServerLevel) (Object) this);
	}

	@Inject(method = "tick", at = @At("TAIL"))
	private void golemlab$tickTail(BooleanSupplier haveTime, CallbackInfo ci) {
		Recorder.levelTickEnd((ServerLevel) (Object) this);
		com.seedjido.golemlab.RaidLab.levelTickEnd((ServerLevel) (Object) this);
	}

	/** Items and experience a dying raider drops are counted here. */
	@Inject(method = "addFreshEntity", at = @At("HEAD"))
	private void golemlab$added(Entity e, CallbackInfoReturnable<Boolean> cir) {
		com.seedjido.golemlab.RaidStats.entityAdded(e);
	}
}
